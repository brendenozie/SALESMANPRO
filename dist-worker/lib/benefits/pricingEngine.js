"use strict";
/**
 * lib/benefits/pricingEngine.ts
 *
 * The single server-authoritative pricing & eligibility engine for the Unified
 * Benefits Ecosystem. Used by product/course detail pages, storefront & Ghuba
 * checkout (lib/pricing), LMS enrollment and the public evaluate API.
 *
 * Evaluation order (per cart):
 *   1. Automatic BenefitProgrammes (promotions, offers, automatic grants, free access) — per line,
 *      ascending `priority`; a non-stackable programme blocks further benefits on that line.
 *   2. One coupon code — BenefitCoupon first, legacy PromotionDiscount as fallback. Applied once
 *      to the combined remaining amount of eligible lines (never once per line).
 *   3. One explicit BenefitAward (approved grant / scholarship) — applied to the remaining amount.
 *
 * Guarantees:
 *   - Never trusts client totals; callers pass server-resolved line amounts.
 *   - Listing/course/category-scoped benefits require a matching resource on the line.
 *   - Resource policies (e.g. PROPERTY) block automatic financial discounts.
 *   - Seller discounts and sponsor-funded contributions are reported separately.
 *   - Sponsor-funded benefits are capped by verified remaining pool funding.
 *   - Total benefit can never exceed the eligible amount (no negative payable).
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.toCartRequest = toCartRequest;
exports.matchesResourceScope = matchesResourceScope;
exports.computeMechanismAmount = computeMechanismAmount;
exports.evaluateCartBenefits = evaluateCartBenefits;
exports.evaluateCheckoutBenefits = evaluateCheckoutBenefits;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const offers_service_1 = require("@/lib/digital-products/offers-service");
const fundingService_1 = require("./fundingService");
const types_1 = require("./types");
function toCartRequest(req) {
    if ("lines" in req && Array.isArray(req.lines))
        return req;
    const single = req;
    const { resourceType, resourceId, categoryId, originalPrice, ...rest } = single;
    return {
        ...rest,
        lines: [{ resourceType, resourceId: resourceId || null, categoryId: categoryId || null, amount: originalPrice }],
    };
}
const SCOPE_COMPAT = {
    MARKETPLACE_LISTING: ["MARKETPLACE_LISTING", "PRODUCT", "SERVICE", "DIGITAL_PRODUCT", "EVENT_TICKET", "RENTAL"],
    PRODUCT: ["PRODUCT", "MARKETPLACE_LISTING", "DIGITAL_PRODUCT"],
    SERVICE: ["SERVICE"],
    DIGITAL_PRODUCT: ["DIGITAL_PRODUCT"],
    COURSE: ["COURSE", "CLASS"],
    CLASS: ["CLASS", "COURSE"],
    EVENT_TICKET: ["EVENT_TICKET"],
    RENTAL: ["RENTAL"],
    PROPERTY: ["PROPERTY"],
};
/**
 * Pure scope matcher. A restriction list that is non-empty REQUIRES the line to
 * carry a matching identifier — a missing identifier is never treated as a match.
 */
function matchesResourceScope(rules, line, ctx) {
    const scope = String(rules.scope || "ALL").toUpperCase();
    if (scope !== "ALL" && scope !== "CATEGORY" && scope !== "COLLECTION") {
        const allowed = SCOPE_COMPAT[scope] || [scope];
        if (!allowed.includes(line.resourceType)) {
            return {
                eligible: false,
                reason: `This benefit only applies to ${scope.toLowerCase().replace(/_/g, " ")} items.`,
            };
        }
    }
    const stores = (rules.eligibleStoreIds || []).filter(Boolean);
    if (stores.length > 0 && (!ctx.companyId || !stores.includes(ctx.companyId))) {
        return { eligible: false, reason: "This benefit is not valid for this store." };
    }
    const categories = (rules.eligibleCategoryIds || []).filter(Boolean);
    if (categories.length > 0 && (!line.categoryId || !categories.includes(line.categoryId))) {
        return { eligible: false, reason: "This benefit does not apply to this category." };
    }
    const isEdu = line.resourceType === "COURSE" || line.resourceType === "CLASS";
    const idList = (isEdu ? rules.eligibleCourseIds : rules.eligibleListingIds) || [];
    const cleanIds = idList.filter(Boolean);
    if (cleanIds.length > 0 && (!line.resourceId || !cleanIds.includes(line.resourceId))) {
        return {
            eligible: false,
            reason: isEdu
                ? "This benefit does not apply to the selected course or class."
                : "This benefit does not apply to the selected listing.",
        };
    }
    // A course-only restriction list must not leak onto marketplace lines (and vice versa)
    const otherList = ((isEdu ? rules.eligibleListingIds : rules.eligibleCourseIds) || []).filter(Boolean);
    if (cleanIds.length === 0 && otherList.length > 0) {
        return { eligible: false, reason: "This benefit applies to other specific items only." };
    }
    const regions = (rules.eligibleRegions || []).filter(Boolean);
    if (regions.length > 0) {
        const normRegion = String(ctx.region || "").trim().toLowerCase();
        if (!normRegion || !regions.some((r) => r.trim().toLowerCase() === normRegion)) {
            return { eligible: false, reason: "This benefit is not available in your region." };
        }
    }
    return { eligible: true };
}
function computeMechanismAmount(params) {
    const base = Math.max(0, (0, types_1.roundMoney)(params.baseAmount));
    if (base <= 0)
        return 0;
    const mech = String(params.mechanism || "").toUpperCase();
    let computed = 0;
    if (mech === "FULL_FUNDING" || mech === "FREE_ENROLLMENT" || mech === "GROUP_ENTITLEMENT") {
        computed = base;
    }
    else if (mech === "PERCENTAGE_DISCOUNT" || mech === "EARLY_BIRD" || mech === "BUNDLE_PRICING") {
        const pct = Math.min(100, Math.max(0, Number(params.percentage || 0)));
        computed = (base * pct) / 100;
    }
    else if (mech === "PARTIAL_FUNDING") {
        if (params.fixedAmount && params.fixedAmount > 0) {
            computed = params.fixedAmount;
        }
        else if (params.percentage && params.percentage > 0) {
            computed = (base * Math.min(100, params.percentage)) / 100;
        }
    }
    else {
        // FIXED_DISCOUNT | FIXED_FUNDING
        computed = Math.max(0, Number(params.fixedAmount || 0));
    }
    if (typeof params.maxCap === "number" && params.maxCap > 0) {
        computed = Math.min(computed, params.maxCap);
    }
    return (0, types_1.roundMoney)(Math.min(base, Math.max(0, computed)));
}
/** Distributes `amount` across lines proportionally to their remaining value (mutates `remaining`). */
function distribute(amount, indexes, remaining) {
    const pool = indexes.reduce((s, i) => s + remaining[i], 0);
    if (pool <= 0 || amount <= 0)
        return;
    let left = (0, types_1.roundMoney)(amount);
    indexes.forEach((i, pos) => {
        const share = pos === indexes.length - 1 ? left : (0, types_1.roundMoney)(Math.min(remaining[i], (amount * remaining[i]) / pool));
        const applied = Math.min(remaining[i], share);
        remaining[i] = (0, types_1.roundMoney)(remaining[i] - applied);
        left = (0, types_1.roundMoney)(left - applied);
    });
}
async function resolveFirstTimeCustomer(companyId, userId, email) {
    if (!email && !userId)
        return undefined;
    try {
        const where = {
            paymentStatus: "COMPLETED",
            ...((0, types_1.isObjectId)(companyId) ? { companyId } : {}),
        };
        if (email)
            where.email = { equals: email, mode: "insensitive" };
        const prior = email ? await prismadb_1.default.customerOrder.count({ where }) : 0;
        return prior === 0;
    }
    catch {
        return undefined;
    }
}
/**
 * Authoritative cart-level evaluation.
 */
async function evaluateCartBenefits(req) {
    const now = req.now || new Date();
    const currency = req.currency || "KES";
    const taxAmount = Math.max(0, (0, types_1.roundMoney)(req.taxAmount || 0));
    const lines = (req.lines || []).map((l) => ({ ...l, amount: Math.max(0, (0, types_1.roundMoney)(l.amount)) }));
    const originalPrice = (0, types_1.roundMoney)(lines.reduce((s, l) => s + l.amount, 0));
    const remaining = lines.map((l) => l.amount);
    const lockedLines = new Set(); // lines where a non-stackable benefit was applied
    const appliedBenefits = [];
    const rejectedBenefits = [];
    const allocations = new Map();
    let promotionalDiscount = 0;
    let couponDiscount = 0;
    let grantContribution = 0;
    let awardAmount = 0;
    const normEmail = (0, types_1.normalizeEmail)(req.beneficiaryEmail);
    const userId = (0, types_1.isObjectId)(req.userId) ? req.userId : null;
    const ctx = { companyId: req.companyId || null, region: req.region || null };
    let firstTimeResolved = false;
    let isFirstTime = req.isFirstTimeCustomer;
    const checkFirstTime = async () => {
        if (isFirstTime === undefined && !firstTimeResolved) {
            firstTimeResolved = true;
            isFirstTime = await resolveFirstTimeCustomer(req.companyId, userId, normEmail);
        }
        // Unknown customer identity => not eligible for first-time-only benefits (fail closed)
        return isFirstTime === true;
    };
    // ── 1. Automatic programmes ─────────────────────────────────────────────
    if (!req.skipAutomaticProgrammes && originalPrice > 0) {
        const tenantOrPlatform = [{ companyId: null }];
        if ((0, types_1.isObjectId)(req.companyId))
            tenantOrPlatform.push({ companyId: req.companyId });
        const programmes = await prismadb_1.default.benefitProgramme.findMany({
            where: {
                OR: tenantOrPlatform,
                status: { in: ["ACTIVE", "PUBLISHED"] },
                grantMode: "AUTOMATIC",
                ...((0, types_1.isObjectId)(req.programmeId) ? { id: req.programmeId } : {}),
            },
            orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
            take: 50,
        });
        const poolUsed = new Map();
        for (const prog of programmes) {
            if (prog.startsAt && now < new Date(prog.startsAt))
                continue;
            if (prog.endsAt && now > new Date(prog.endsAt))
                continue;
            if (prog.expiresAt && now > new Date(prog.expiresAt))
                continue;
            if (prog.minPurchaseAmount && originalPrice < prog.minPurchaseAmount)
                continue;
            if (prog.maxBeneficiaries && prog.currentBeneficiaries >= prog.maxBeneficiaries)
                continue;
            if (prog.seatCapacity && prog.seatsFilled >= prog.seatCapacity)
                continue;
            if (prog.firstTimeCustomerOnly && !(await checkFirstTime()))
                continue;
            const sponsorFunded = (0, fundingService_1.isSponsorFundedMode)(prog.fundingMode);
            let poolLeft = sponsorFunded ? (0, fundingService_1.computeRemainingProgrammeFunding)(prog) : Number.POSITIVE_INFINITY;
            if (poolLeft <= 0)
                continue;
            let progTotal = 0;
            for (let i = 0; i < lines.length; i++) {
                if (remaining[i] <= 0 || lockedLines.has(i))
                    continue;
                const line = lines[i];
                const policy = types_1.RESOURCE_BENEFIT_POLICIES[line.resourceType] || types_1.RESOURCE_BENEFIT_POLICIES.ALL;
                if (!policy.allowsAutomaticFinancialDiscount)
                    continue;
                if (prog.benefitType === "SCHOLARSHIP" && !policy.allowsScholarships)
                    continue;
                if (prog.benefitType === "GRANT" && !policy.allowsGrants)
                    continue;
                const scope = matchesResourceScope({
                    scope: prog.resourceScope,
                    eligibleListingIds: prog.eligibleListingIds,
                    eligibleCourseIds: prog.eligibleCourseIds,
                    eligibleCategoryIds: prog.eligibleCategoryIds,
                    eligibleStoreIds: prog.eligibleStoreIds,
                    eligibleRegions: prog.eligibleRegions,
                }, line, ctx);
                if (!scope.eligible)
                    continue;
                let amount = computeMechanismAmount({
                    mechanism: prog.mechanism,
                    baseAmount: remaining[i],
                    percentage: prog.discountPercentage,
                    fixedAmount: prog.perBeneficiaryAllocation ?? prog.discountAmount,
                    maxCap: prog.maxDiscountAmount,
                });
                amount = (0, types_1.roundMoney)(Math.min(amount, poolLeft));
                if (amount <= 0)
                    continue;
                remaining[i] = (0, types_1.roundMoney)(remaining[i] - amount);
                poolLeft = (0, types_1.roundMoney)(poolLeft - amount);
                progTotal = (0, types_1.roundMoney)(progTotal + amount);
                if (!prog.stackable)
                    lockedLines.add(i);
            }
            if (progTotal <= 0)
                continue;
            poolUsed.set(prog.id, (poolUsed.get(prog.id) || 0) + progTotal);
            if (sponsorFunded)
                grantContribution = (0, types_1.roundMoney)(grantContribution + progTotal);
            else
                promotionalDiscount = (0, types_1.roundMoney)(promotionalDiscount + progTotal);
            allocations.set(prog.id, {
                programmeId: prog.id,
                sponsorId: prog.sponsorId,
                fundingMode: prog.fundingMode,
                amount: progTotal,
            });
            appliedBenefits.push({
                source: "PROGRAMME",
                id: prog.id,
                name: prog.name,
                benefitType: prog.benefitType,
                mechanism: prog.mechanism,
                fundingMode: prog.fundingMode,
                amount: progTotal,
                sponsorId: prog.sponsorId,
                programmeId: prog.id,
            });
        }
    }
    // ── 2. Coupon code ──────────────────────────────────────────────────────
    const cleanCode = (0, types_1.normalizeCode)(req.couponCode);
    if (cleanCode) {
        const scopeKeys = ["PLATFORM"];
        if ((0, types_1.isObjectId)(req.companyId))
            scopeKeys.unshift(req.companyId);
        const coupon = await prismadb_1.default.benefitCoupon.findFirst({
            where: { code: cleanCode, companyScopeKey: { in: scopeKeys } },
            include: { programme: true },
            orderBy: { companyScopeKey: "asc" },
        });
        if (coupon) {
            const fail = (reasonCode, message) => rejectedBenefits.push({ source: "COUPON", id: coupon.id, code: coupon.code, reasonCode, message });
            const restrictedUsers = coupon.assignedBeneficiaryUserIds || [];
            const restrictedEmails = (coupon.assignedBeneficiaryEmails || []).map(types_1.normalizeEmail);
            const hasRestriction = restrictedUsers.length > 0 || restrictedEmails.length > 0;
            const isAssigned = !hasRestriction ||
                Boolean(userId && restrictedUsers.includes(userId)) ||
                Boolean(normEmail && restrictedEmails.includes(normEmail));
            if (coupon.status !== "ACTIVE") {
                fail("INACTIVE", `This coupon is ${coupon.status.toLowerCase()}.`);
            }
            else if (coupon.startsAt && now < new Date(coupon.startsAt)) {
                fail("NOT_STARTED", "This coupon is not active yet.");
            }
            else if (coupon.expiresAt && now > new Date(coupon.expiresAt)) {
                fail("EXPIRED", "This coupon has expired.");
            }
            else if (coupon.maxTotalRedemptions && coupon.currentRedemptions >= coupon.maxTotalRedemptions) {
                fail("EXHAUSTED", "This coupon has reached its redemption limit.");
            }
            else if (coupon.minPurchaseAmount && originalPrice < coupon.minPurchaseAmount) {
                fail("MIN_PURCHASE_NOT_MET", `A minimum of ${coupon.currency} ${coupon.minPurchaseAmount.toFixed(2)} is required.`);
            }
            else if (coupon.firstTimeCustomerOnly && !(await checkFirstTime())) {
                fail("FIRST_TIME_ONLY", "This coupon is for first-time customers only.");
            }
            else if (!isAssigned) {
                fail("BENEFICIARY_NOT_ASSIGNED", "This coupon is assigned to specific beneficiaries.");
            }
            else if (coupon.maxRedemptionsPerUser > 0 && !userId && !normEmail) {
                fail("IDENTITY_REQUIRED", "Sign in or provide your email to use this coupon.");
            }
            else {
                let userUses = 0;
                if (coupon.maxRedemptionsPerUser > 0) {
                    userUses = await prismadb_1.default.benefitReservation.count({
                        where: {
                            couponId: coupon.id,
                            status: { in: ["RESERVED", "COMMITTED"] },
                            OR: [...(userId ? [{ userId }] : []), ...(normEmail ? [{ beneficiaryEmail: normEmail }] : [])],
                        },
                    });
                }
                if (coupon.maxRedemptionsPerUser > 0 && userUses >= coupon.maxRedemptionsPerUser) {
                    fail("PER_USER_LIMIT_REACHED", "You have already used this coupon the maximum number of times.");
                }
                else {
                    let lastReason = "";
                    const eligibleIdx = [];
                    let stackBlocked = false;
                    lines.forEach((line, i) => {
                        if (remaining[i] <= 0)
                            return;
                        const policy = types_1.RESOURCE_BENEFIT_POLICIES[line.resourceType] || types_1.RESOURCE_BENEFIT_POLICIES.ALL;
                        if (!policy.allowsCoupons) {
                            lastReason = "Coupons cannot be applied to this type of listing.";
                            return;
                        }
                        if (lockedLines.has(i) && !coupon.stackable) {
                            stackBlocked = true;
                            return;
                        }
                        const scope = matchesResourceScope({
                            scope: coupon.resourceScope,
                            eligibleListingIds: coupon.eligibleListingIds,
                            eligibleCourseIds: coupon.eligibleCourseIds,
                            eligibleCategoryIds: coupon.eligibleCategoryIds,
                            eligibleStoreIds: coupon.eligibleStoreIds,
                            eligibleRegions: coupon.eligibleRegions,
                        }, line, ctx);
                        if (scope.eligible)
                            eligibleIdx.push(i);
                        else
                            lastReason = scope.reason || lastReason;
                    });
                    const base = (0, types_1.roundMoney)(eligibleIdx.reduce((s, i) => s + remaining[i], 0));
                    if (eligibleIdx.length === 0 || base <= 0) {
                        if (stackBlocked)
                            fail("STACKING_NOT_ALLOWED", "This coupon cannot be combined with the active offer on these items.");
                        else
                            fail("TARGET_NOT_ELIGIBLE", lastReason || "This coupon does not apply to the items selected.");
                    }
                    else {
                        const isPct = coupon.mechanism === "PERCENTAGE_DISCOUNT" || coupon.mechanism === "EARLY_BIRD";
                        let amount = computeMechanismAmount({
                            mechanism: coupon.mechanism,
                            baseAmount: base,
                            percentage: isPct ? coupon.value : null,
                            fixedAmount: isPct ? null : coupon.value,
                            maxCap: coupon.maxDiscountAmount,
                        });
                        const sponsorFunded = (0, fundingService_1.isSponsorFundedMode)(coupon.fundingMode);
                        if (sponsorFunded) {
                            if (!coupon.programme) {
                                amount = 0; // sponsor-funded coupons MUST draw from a verified programme pool
                            }
                            else {
                                const already = allocations.get(coupon.programme.id)?.amount || 0;
                                const pool = Math.max(0, (0, fundingService_1.computeRemainingProgrammeFunding)(coupon.programme) - already);
                                amount = (0, types_1.roundMoney)(Math.min(amount, pool));
                            }
                        }
                        if (amount <= 0) {
                            fail(sponsorFunded ? "FUNDING_UNAVAILABLE" : "NO_APPLICABLE_DISCOUNT", sponsorFunded ? "This sponsored coupon has no remaining verified funding." : "This coupon gives no discount on the current total.");
                        }
                        else {
                            distribute(amount, eligibleIdx, remaining);
                            if (!coupon.stackable)
                                eligibleIdx.forEach((i) => lockedLines.add(i));
                            if (sponsorFunded && coupon.programme) {
                                grantContribution = (0, types_1.roundMoney)(grantContribution + amount);
                                const prev = allocations.get(coupon.programme.id);
                                allocations.set(coupon.programme.id, {
                                    programmeId: coupon.programme.id,
                                    sponsorId: coupon.programme.sponsorId,
                                    fundingMode: coupon.fundingMode,
                                    amount: (0, types_1.roundMoney)((prev?.amount || 0) + amount),
                                });
                            }
                            else {
                                couponDiscount = (0, types_1.roundMoney)(couponDiscount + amount);
                            }
                            appliedBenefits.push({
                                source: "COUPON",
                                id: coupon.id,
                                name: coupon.name,
                                code: coupon.code,
                                benefitType: "COUPON_CAMPAIGN",
                                mechanism: coupon.mechanism,
                                fundingMode: coupon.fundingMode,
                                amount,
                                sponsorId: coupon.sponsorId,
                                programmeId: coupon.programmeId,
                            });
                        }
                    }
                }
            }
        }
        else if ((0, types_1.isObjectId)(req.companyId)) {
            // Backwards-compatible fallback to the legacy PromotionDiscount table
            const eligibleIdx = lines
                .map((l, i) => i)
                .filter((i) => remaining[i] > 0 && (types_1.RESOURCE_BENEFIT_POLICIES[lines[i].resourceType] || types_1.RESOURCE_BENEFIT_POLICIES.ALL).allowsCoupons)
                .filter((i) => !lockedLines.has(i));
            const base = (0, types_1.roundMoney)(eligibleIdx.reduce((s, i) => s + remaining[i], 0));
            const first = eligibleIdx.length > 0 ? lines[eligibleIdx[0]] : null;
            const targetMap = {
                COURSE: "COURSE",
                CLASS: "COURSE",
                DIGITAL_PRODUCT: "DIGITAL",
                PRODUCT: "PRODUCT",
            };
            if (!first || base <= 0) {
                rejectedBenefits.push({
                    source: "LEGACY_PROMO",
                    code: cleanCode,
                    reasonCode: "TARGET_NOT_ELIGIBLE",
                    message: "This promo code cannot be combined with the active offer on these items.",
                });
            }
            else {
                const legacy = await (0, offers_service_1.validateAndPricePromoCode)({
                    companyId: req.companyId,
                    code: cleanCode,
                    subtotal: base,
                    customerEmail: normEmail || undefined,
                    customerUserId: userId || undefined,
                    targetType: lines.length === 1 ? targetMap[first.resourceType] || "ALL" : "ALL",
                    targetId: lines.length === 1 ? first.resourceId || undefined : undefined,
                });
                if (legacy.valid && legacy.discountAmount > 0) {
                    const amount = (0, types_1.roundMoney)(Math.min(base, legacy.discountAmount));
                    distribute(amount, eligibleIdx, remaining);
                    couponDiscount = (0, types_1.roundMoney)(couponDiscount + amount);
                    appliedBenefits.push({
                        source: "LEGACY_PROMO",
                        id: legacy.promoId,
                        name: legacy.name,
                        code: legacy.code,
                        benefitType: "COUPON_CAMPAIGN",
                        mechanism: legacy.discountType === "PERCENTAGE" ? "PERCENTAGE_DISCOUNT" : "FIXED_DISCOUNT",
                        fundingMode: "SELLER_DISCOUNT",
                        amount,
                    });
                }
                else if (!legacy.valid) {
                    const errLegacy = legacy;
                    rejectedBenefits.push({ source: "LEGACY_PROMO", code: cleanCode, reasonCode: errLegacy.code, message: errLegacy.message });
                }
            }
        }
        else {
            rejectedBenefits.push({ source: "COUPON", code: cleanCode, reasonCode: "NOT_FOUND", message: "Coupon code not found." });
        }
    }
    // ── 3. Explicit approved award (grant / scholarship) ────────────────────
    if ((0, types_1.isObjectId)(req.awardId) || req.awardCode) {
        const award = await prismadb_1.default.benefitAward.findFirst({
            where: (0, types_1.isObjectId)(req.awardId) ? { id: req.awardId } : { awardCode: (0, types_1.normalizeCode)(req.awardCode) },
            include: { programme: true },
        });
        if (!award) {
            rejectedBenefits.push({ source: "AWARD", code: req.awardCode || undefined, reasonCode: "AWARD_NOT_FOUND", message: "Grant or scholarship award not found." });
        }
        else {
            const failAward = (reasonCode, message) => rejectedBenefits.push({ source: "AWARD", id: award.id, code: award.awardCode, reasonCode, message });
            const ownerMatches = Boolean(userId && award.beneficiaryUserId === userId) ||
                Boolean(normEmail && (0, types_1.normalizeEmail)(award.beneficiaryEmail) === normEmail);
            const available = (0, types_1.roundMoney)(Math.max(0, award.awardedAmount - award.reservedAmount - award.utilizedAmount));
            const awardIdx = lines
                .map((_, i) => i)
                .filter((i) => remaining[i] > 0)
                .filter((i) => !award.resourceId || lines[i].resourceId === award.resourceId)
                .filter((i) => {
                const policy = types_1.RESOURCE_BENEFIT_POLICIES[lines[i].resourceType] || types_1.RESOURCE_BENEFIT_POLICIES.ALL;
                return award.programme?.benefitType === "SCHOLARSHIP" ? policy.allowsScholarships : policy.allowsGrants;
            });
            const base = (0, types_1.roundMoney)(awardIdx.reduce((s, i) => s + remaining[i], 0));
            if (!ownerMatches) {
                failAward("BENEFICIARY_MISMATCH", "This award belongs to another beneficiary.");
            }
            else if (!["ISSUED", "PARTIALLY_REDEEMED"].includes(award.status)) {
                failAward("AWARD_UNAVAILABLE", `This award is ${award.status.toLowerCase().replace(/_/g, " ")}.`);
            }
            else if (award.expiresAt && now > new Date(award.expiresAt)) {
                failAward("AWARD_EXPIRED", "This award has expired.");
            }
            else if (award.companyId && (0, types_1.isObjectId)(req.companyId) && award.companyId !== req.companyId) {
                failAward("TENANT_MISMATCH", "This award is not valid at this store.");
            }
            else if (awardIdx.length === 0 || base <= 0) {
                failAward("RESOURCE_MISMATCH", "This award does not cover the items selected.");
            }
            else if (available <= 0) {
                failAward("AWARD_EXHAUSTED", "This award has no remaining balance.");
            }
            else {
                const contribution = (0, types_1.roundMoney)(Math.min(base, available));
                distribute(contribution, awardIdx, remaining);
                grantContribution = (0, types_1.roundMoney)(grantContribution + contribution);
                awardAmount = contribution;
                appliedBenefits.push({
                    source: "AWARD",
                    id: award.id,
                    name: award.programme?.name || "Approved grant / scholarship",
                    code: award.awardCode,
                    benefitType: (award.programme?.benefitType || "GRANT"),
                    mechanism: (award.programme?.mechanism || "PARTIAL_FUNDING"),
                    fundingMode: (award.programme?.fundingMode || "SPONSOR_FUNDED"),
                    amount: contribution,
                    sponsorId: award.sponsorId,
                    programmeId: award.programmeId,
                });
            }
        }
    }
    const payableBeforeTax = (0, types_1.roundMoney)(remaining.reduce((s, r) => s + r, 0));
    const totalBenefitValue = (0, types_1.roundMoney)(promotionalDiscount + couponDiscount + grantContribution);
    // Tax is charged on the beneficiary's payable share; a fully-funded item carries no payable tax.
    const effectiveTax = payableBeforeTax <= 0 ? 0 : originalPrice > 0 ? (0, types_1.roundMoney)((taxAmount * payableBeforeTax) / originalPrice) : taxAmount;
    const finalPayableAmount = (0, types_1.roundMoney)(Math.max(0, payableBeforeTax + effectiveTax));
    return {
        originalPrice,
        promotionalDiscount,
        couponDiscount,
        grantContribution,
        otherFunding: 0,
        totalBenefitValue,
        taxAmount: effectiveTax,
        finalPayableAmount,
        isZeroPayment: finalPayableAmount <= 0,
        currency,
        appliedBenefits,
        rejectedBenefits,
        programmeAllocations: Array.from(allocations.values()),
        awardAmount,
        lines: lines.map((l, i) => ({
            ...l,
            benefitAmount: (0, types_1.roundMoney)(l.amount - remaining[i]),
            payableAmount: remaining[i],
        })),
    };
}
/** Single-resource evaluation (detail pages, enrollment). */
async function evaluateCheckoutBenefits(req) {
    return evaluateCartBenefits(toCartRequest(req));
}
