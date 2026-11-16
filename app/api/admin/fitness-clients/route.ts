

import prisma from '@/server/db/prismadb';
import bcrypt from 'bcryptjs';
import { withApiHandler } from '@/lib/hooks/withApiHandler';
import { formatResponse } from '@/lib/formatResponse';
import { cacheGet, cacheSet, cacheDel } from '@/lib/cache';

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
    photoUrl: string;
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
    async function generateUniqueConsumerLoginCode(): Promise<string> {
        for (let i = 0; i < 10; i++) {
            const code = Math.floor(100000 + Math.random() * 900000).toString();
            const existing = await prisma.consumer.findFirst({ where: { loginCode: code }, select: { id: true } });
            if (!existing) return code;
        }
        return `${Date.now().toString().slice(-6)}`;
    }

    const getClientsLogic = async (_req: Request, context: { companyId?: string }) => {
        const companyId = context.companyId;

        if (!companyId) {
            return formatResponse(false, null, 'Authorized tenant companyId is required.', 403);
        }

        const CACHE_KEY = `admin:fitness-clients:${companyId}`;
        const CACHE_TTL = 60;

        try {
            const cachedClients = await cacheGet<FormattedClient[]>(CACHE_KEY);

            if (cachedClients) {
                const response = formatResponse(true, cachedClients, 'Clients retrieved successfully', 200);
                response.headers.set('Cache-Control', 's-maxage=60, stale-while-revalidate=30');
                return response;
            }

            // Query canonical Consumer records + active FitnessMembership, plus any legacy Client records
            const [consumers, legacyClients] = await Promise.all([
                prisma.consumer.findMany({
                    where: { companyId },
                    include: {
                        user: { select: { id: true, name: true, email: true, phone: true, image: true } },
                        memberships: {
                            include: { plan: { select: { name: true } } },
                            orderBy: { createdAt: 'desc' },
                            take: 1,
                        },
                    },
                    orderBy: { createdAt: 'desc' },
                }),
                prisma.client.findMany({
                    where: { companyId },
                    select: CLIENT_SELECT,
                    orderBy: { joinDate: 'desc' },
                }),
            ]);

            const consumerUserIds = new Set(consumers.map((c) => c.userId));

                const formattedConsumers = consumers.map((c) => {
                    const latestMembership = c.memberships[0];
                    return {
                        id: c.id,
                        consumerId: c.id,
                        userId: c.userId,
                        loginCode: c.loginCode || undefined,
                        name: c.user?.name || 'N/A',
                        email: c.user?.email || 'N/A',
                        phone: c.user?.phone || 'N/A',
                        membershipType: latestMembership?.plan?.name || c.membershipType || 'Standard',
                        membershipStatus: latestMembership?.status || c.membershipStatus || 'PENDING',
                        joinDate: c.createdAt?.toISOString().split('T')[0],
                        lastActive: c.updatedAt?.toISOString().split('T')[0],
                        photoUrl: c.user?.image || 'https://placehold.co/128x128/E0E7FF/4338CA?text=No+Photo',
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
                        photoUrl: client.photoUrl || 'https://placehold.co/128x128/E0E7FF/4338CA?text=No+Photo',
                    }));

                const formattedClients = [...formattedConsumers, ...legacyOnly];

                await cacheSet(CACHE_KEY, formattedClients, CACHE_TTL);

                const response = formatResponse(true, formattedClients, 'Clients retrieved successfully', 200);
                response.headers.set('Cache-Control', 's-maxage=60, stale-while-revalidate=30');
                return response;
            } catch (error: any) {
                console.error('Error fetching fitness clients:', error);
                return formatResponse(false, null, 'Failed to fetch clients', 500);
            }
        };

        export const GET = withApiHandler(getClientsLogic, { requireAuth: true, requireTenant: true });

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
                const body = await req.json();
                const {
                    name,
                    email,
                    password,
                    phone,
                    membershipType,
                    membershipStatus,
                    photoUrl,
                } = body;

                const companyId = context.companyId;
                if (!companyId) {
                    return formatResponse(false, null, 'Authorized tenant companyId is required.', 403);
                }

                try {
                    if (!name || !email || !password || !membershipType || !membershipStatus) {
                        return formatResponse(false, null, 'Name, email, password, membership type, and status are required.', 400);
                    }
                    if (password.length < 8) {
                        return formatResponse(false, null, 'Password must be at least 8 characters long.', 400);
                    }

                    const existingUser = await prisma.user.findUnique({ where: { email } });
                    if (existingUser) {
                        return formatResponse(false, null, 'A user with this email already exists.', 409);
                    }

                    const hashedPassword = await bcrypt.hash(password, 10);
                    const loginCode = await generateUniqueConsumerLoginCode();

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
                                        membershipType,
                                        membershipStatus,
                                    },
                                    include: {
                                        user: { select: { id: true, name: true, email: true, phone: true, image: true } },
                                    },
                                });

                                await tx.client.create({
                                    data: {
                                        userId: newUser.id,
                                        companyId,
                                        membershipType,
                                        membershipStatus,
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
                                membershipType: newConsumer.membershipType || 'Standard',
                                membershipStatus: newConsumer.membershipStatus,
                                joinDate: newConsumer.createdAt?.toISOString().split('T')[0],
                                lastActive: newConsumer.updatedAt?.toISOString().split('T')[0],
                                photoUrl: newConsumer.user?.image || 'https://placehold.co/128x128/E0E7FF/4338CA?text=No+Photo',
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

                    export const POST = withApiHandler(postClientLogic, { requireAuth: true, requireTenant: true });
