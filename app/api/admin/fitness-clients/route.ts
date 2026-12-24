

import prisma from '@/server/db/prismadb';
import { randomBytes } from 'crypto';
import bcrypt from 'bcryptjs';
import { withApiHandler, type HandlerContext } from '@/lib/hooks/withApiHandler';
import { formatResponse } from '@/lib/formatResponse';
import { cacheGet, cacheSet, cacheDel } from '@/lib/cache';
import { FITNESS_DESK, FITNESS_VIEW, fitnessAbilities, memberScope, seesOwnOnly } from '@/lib/fitness/access';
import { personSearch } from '@/lib/fitness/http';
import { memberWhere, newLoginCode } from '@/lib/fitness/members';
import { membershipLabel } from '@/lib/fitness/rules';

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// ============================================================================
// CONSTANTS & OPTIMIZATIONS
// ============================================================================

/**
 * Type definition for formatted client response
 */
interface FormattedClient {
    id: string;
    userId: string;
    name: string;
    email: string;
    phone: string;
    membershipType: string;
    membershipStatus: string;
    joinDate: string;
    lastActive: string;
    photoUrl: string | null;
}

/**
 * OPTIMIZATION: Constant selection object for database queries.
 * Uses `select` instead of `include` to fetch only required fields.
 */
const CLIENT_SELECT = {
    id: true,
    userId: true,
    membershipType: true,
    membershipStatus: true,
    joinDate: true,
    lastActive: true,
    photoUrl: true,
    user: {
        select: {
            id: true,
            name: true,
            email: true,
            phone: true,
        },
    },
};

// Type definition for the context object
type RouteContext = {
    params: {
        adminSlug: string; // The dynamic part of the URL: /admin/[adminSlug]
    };
};

// ============================================================================
// GET HANDLER - Cache-First Pattern with Edge Caching
// ============================================================================

/**
 * GET /api/admin/fitness-clients
 * 
 * OPTIMIZATIONS:
 * 1. Cache-First: Checks Redis before hitting the database
 * 2. Selective Fields: Uses `select` to fetch only required fields
 * 3. Flat Response: Returns flattened data structure
 * 4. Edge Caching: Includes Cache-Control headers
 */
const getClientsLogic = async (req: Request, context: HandlerContext) => {
    const companyId = context.companyId;

    if (!companyId) {
        return formatResponse(false, null, 'Authorized tenant companyId is required.', 403);
    }

    const q = new URL(req.url).searchParams.get('q')?.trim().slice(0, 80) || '';
    const own = seesOwnOnly(context.authContext);
    const meta = { abilities: fitnessAbilities(context.authContext) } as any;
    // Only the plain, full list is shared between people.
    const CACHE_KEY = q || own ? null : `admin:fitness-clients:${companyId}`;
    const CACHE_TTL = 60;

    try {
        const cachedClients = CACHE_KEY ? await cacheGet<FormattedClient[]>(CACHE_KEY) : null;

        if (cachedClients) {
            return formatResponse(true, cachedClients, 'Clients retrieved successfully', 200, meta);
        }

        // Query canonical Consumer records + active FitnessMembership, plus any legacy Client records
        const [consumers, legacyClients] = await Promise.all([
            prisma.consumer.findMany({
                where: { AND: [memberWhere(companyId), memberScope(context.authContext, companyId), ...(q ? [personSearch(q)] : [])] },
                include: {
                    user: { select: { id: true, name: true, email: true, phone: true, image: true } },
                    fitnessMemberships: {
                        where: { companyId },
                        include: { plan: { select: { name: true } } },
                        orderBy: { endDate: 'desc' },
                        take: 5,
                    },
                },
                orderBy: { createdAt: 'desc' },
                take: 500,
            }),
            own ? [] : prisma.client.findMany({
                where: { companyId, ...(q ? { user: { is: { name: { contains: q, mode: 'insensitive' as const } } } } : {}) },
                select: CLIENT_SELECT,
                orderBy: { joinDate: 'desc' },
                take: 500,
            }),
        ]);

        const consumerUserIds = new Set(consumers.map((c) => c.userId));

        const formattedConsumers = consumers.map((c) => {
            const latestMembership = c.fitnessMemberships.find((m) => m.status === 'ACTIVE' || m.status === 'SUSPENDED') || c.fitnessMemberships[0];
            return {
                id: c.id,
                consumerId: c.id,
                userId: c.userId,
                loginCode: c.loginCode || undefined,
                name: c.user?.name || 'N/A',
                // Trainers write to their members through the gym.
                email: own ? 'N/A' : c.user?.email || 'N/A',
                phone: own ? 'N/A' : c.user?.phone || 'N/A',
                registeredHere: c.companyId === companyId,
                membershipType: latestMembership?.plan?.name || 'No membership',
                membershipStatus: latestMembership ? membershipLabel(latestMembership) : 'NONE',
                membershipEnds: latestMembership?.endDate?.toISOString() || null,
                joinDate: c.createdAt?.toISOString().split('T')[0],
                lastActive: c.updatedAt?.toISOString().split('T')[0],
                photoUrl: c.user?.image || null,
            };
        });

        const legacyOnly = legacyClients
            .filter((cl) => !consumerUserIds.has(cl.userId))
            .map((client) => ({
                id: client.id,
                userId: client.userId,
                name: client.user?.name || 'N/A',
                email: client.user?.email || 'N/A',
                phone: client.user?.phone || 'N/A',
                membershipType: client.membershipType || 'Standard',
                membershipStatus: client.membershipStatus,
                joinDate: client.joinDate?.toISOString().split('T')[0],
                lastActive: client.lastActive?.toISOString().split('T')[0],
                photoUrl: client.photoUrl || null,
            }));

        const formattedClients = [...formattedConsumers, ...legacyOnly];

        if (CACHE_KEY) await cacheSet(CACHE_KEY, formattedClients, CACHE_TTL);
        // Never by a shared proxy: the list depends on who asks.
        return formatResponse(true, formattedClients, 'Clients retrieved successfully', 200, meta);
    } catch (error: any) {
        console.error('Error fetching fitness clients:', error);
        return formatResponse(false, null, 'Failed to fetch clients', 500);
    }
};

export const GET = withApiHandler(getClientsLogic, { requireAuth: true, requireTenant: true, requiredPermissions: [...FITNESS_VIEW, "customers.view"] });

// ============================================================================
// POST HANDLER - Atomic Operations with Cache Invalidation
// ============================================================================

/**
 * POST /api/admin/fitness-clients
 * 
 * OPTIMIZATIONS:
 * 1. Input Validation: Validates all required fields upfront
 * 2. Atomic Operations: Uses Prisma transaction for creating User and Client
 * 3. Selective Return: Returns only required fields using select
 * 4. Cache Invalidation: Invalidates all admin:fitness-clients:* cache keys
 * 5. Flat Response: Returns flattened data structure
 */
const postClientLogic = async (req: Request, context: { companyId?: string }) => {
    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const {
        name,
        email,
        password,
        phone,
        photoUrl,
    } = body;

    const companyId = context.companyId;
    if (!companyId) {
        return formatResponse(false, null, 'Authorized tenant companyId is required.', 403);
    }

    try {
        if (!name || !email) {
            return formatResponse(false, null, 'Name and email are required.', 400);
        }
        if (password && password.length < 8) {
            return formatResponse(false, null, 'Password must be at least 8 characters long.', 400);
        }

        const existingUser = await prisma.user.findFirst({ where: { email: { equals: String(email).trim(), mode: 'insensitive' } }, select: { id: true } });
        if (existingUser) {
            return formatResponse(false, null, 'A user with this email already exists. Ask them to sign in on your website and book or join there; they then appear in this list.', 409);
        }

        // Without a password the member sets one with "Forgot password".
        const hashedPassword = await bcrypt.hash(password || randomBytes(24).toString('hex'), 10);
        const loginCode = await newLoginCode();

        // Create User, canonical Consumer, and legacy Client atomically
        const { newConsumer } = await prisma.$transaction(async (tx) => {
            const newUser = await tx.user.create({
                data: {
                    name,
                    email,
                    password: hashedPassword,
                    phone: phone || null,
                    image: photoUrl || null,
                    role: 'CLIENT',
                    status: 'ACTIVE',
                    company: { connect: { id: companyId } },
                },
            });

            const createdConsumer = await tx.consumer.create({
                data: {
                    userId: newUser.id,
                    companyId,
                    loginCode,
                    // A membership is sold or given on the Memberships page. Typing a status here opens nothing.
                    membershipStatus: 'PENDING',
                },
                include: {
                    user: { select: { id: true, name: true, email: true, phone: true, image: true } },
                },
            });

            await tx.client.create({
                data: {
                    userId: newUser.id,
                    companyId,
                    membershipStatus: 'PENDING',
                    photoUrl: photoUrl || null,
                    joinDate: new Date(),
                    lastActive: new Date(),
                },
            });

            return { newConsumer: createdConsumer };
        });

        await cacheDel(`admin:fitness-clients:${companyId}`);

        const formattedNewClient = {
            id: newConsumer.id,
            consumerId: newConsumer.id,
            userId: newConsumer.userId,
            loginCode: newConsumer.loginCode,
            name: newConsumer.user?.name || 'N/A',
            email: newConsumer.user?.email || 'N/A',
            phone: newConsumer.user?.phone || 'N/A',
            membershipType: 'No membership',
            membershipStatus: 'NONE',
            joinDate: newConsumer.createdAt?.toISOString().split('T')[0],
            lastActive: newConsumer.updatedAt?.toISOString().split('T')[0],
            photoUrl: newConsumer.user?.image || null,
        };

        return formatResponse(true, formattedNewClient, 'Client created successfully', 201);
    } catch (error: any) {
        console.error('Error creating fitness client:', error);
        if (error.code === 'P2002') {
            return formatResponse(false, null, 'A user with this email already exists', 409);
        }

        return formatResponse(false, null, 'Failed to create client', 500);
    }
};

export const POST = withApiHandler(postClientLogic, { requireAuth: true, requireTenant: true, requiredPermissions: [...FITNESS_DESK, "customers.create"] });
