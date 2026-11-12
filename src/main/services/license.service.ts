import * as jwt from 'jsonwebtoken'
import { getPrismaClient } from '../database'
import { hashPassword, comparePassword } from '../auth/jwt'
import { executeQuery } from '../database/supabase.client'
import { MachineIdService } from './machineId.service'
import { TierLimits, TIER_LIMITS } from '../../shared/config/tierConfig'
import dotenv from 'dotenv'

dotenv.config()

export type LicenseTier = 'STARTER' | 'PRO' | 'ENTERPRISE' | 'NONE'
export type BillingCycle = 'MONTHLY' | 'ANNUALLY' | null

export interface LicenseStatus {
    isActive: boolean
    tier: LicenseTier
    cycle?: BillingCycle
    expiresAt: string | null
    email?: string | null
    limits?: TierLimits
    serverTime?: string | null
}

export interface LicensePayload {
    tier: LicenseTier
    cycle?: BillingCycle
    expiresAt: string
    email?: string
    machineId: string
    serverTime: string
    limits: TierLimits
}

export class LicenseService {
    private static instance: LicenseService
    private readonly publicKey: string

    private constructor() {
        this.publicKey = process.env.LICENSE_PUBLIC_KEY || 'pos-ims-demo-secret-key-2024'
    }

    public static getInstance(): LicenseService {
        if (!LicenseService.instance) {
            LicenseService.instance = new LicenseService()
        }
        return LicenseService.instance
    }

    /**
     * Activates the application using Email and Password (Cloud Login).
     */
    public async activate(email: string, password: string): Promise<{ success: boolean; error?: string; status?: LicenseStatus }> {
        try {
            // 1. Check Supabase for the user
            const userResult = await executeQuery('SELECT * FROM "User" WHERE email = $1', [email]);
            if (userResult.rows.length === 0) {
                return { success: false, error: 'Invalid email or password.' }
            }

            const cloudUser = userResult.rows[0];
            const isValidPassword = await comparePassword(password, cloudUser.password);
            
            if (!isValidPassword) {
                return { success: false, error: 'Invalid email or password.' }
            }

            // 2. Fetch Subscription and Plan info
            // In the real system, this would call /api/subscription/status
            // For now we do a direct query
            const subResult = await executeQuery(
                `SELECT s.*, 
                        p."maxProducts", p."maxUsers", p."maxCustomers", p."maxSuppliers",
                        p."hasReports", p."hasDiscounts", p."hasPurchaseOrders", p."hasBarcode"
                 FROM "Subscription" s 
                 LEFT JOIN "Plan" p ON s.tier = p.name 
                 WHERE s."userId" = $1 AND s.status IN ('ACTIVE', 'PENDING') 
                 ORDER BY s."createdAt" DESC LIMIT 1`,
                [cloudUser.id]
            );

            if (subResult.rows.length === 0) {
                return { success: false, error: 'No active subscription found. Please select a plan on our website.' }
            }

            const subscription = subResult.rows[0];
            
            // Check device limit
            const machineId = MachineIdService.getMachineId();
            // TODO: In a real backend, insert into DeviceActivation and check limits here.
            
            const mockTier = subscription.tier as LicenseTier;
            const mockCycle = subscription.cycle as BillingCycle;
            const expiresAt = new Date(subscription.expiresAt || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
            const serverTime = new Date().toISOString(); // Mocking server time

            const limits: TierLimits = {
                maxProducts: subscription.maxProducts ?? TIER_LIMITS[mockTier]?.maxProducts ?? 0,
                maxUsers: subscription.maxUsers ?? TIER_LIMITS[mockTier]?.maxUsers ?? 0,
                maxCustomers: subscription.maxCustomers ?? TIER_LIMITS[mockTier]?.maxCustomers ?? 0,
                maxSuppliers: subscription.maxSuppliers ?? TIER_LIMITS[mockTier]?.maxSuppliers ?? 0,
                hasReports: subscription.hasReports ?? TIER_LIMITS[mockTier]?.hasReports ?? false,
                hasDiscounts: subscription.hasDiscounts ?? TIER_LIMITS[mockTier]?.hasDiscounts ?? false,
                hasPurchaseOrders: subscription.hasPurchaseOrders ?? TIER_LIMITS[mockTier]?.hasPurchaseOrders ?? false,
                hasBarcode: subscription.hasBarcode ?? TIER_LIMITS[mockTier]?.hasBarcode ?? false,
            };

            // Auto-generate the JWT locally with the cloud details
            const payload: LicensePayload = {
                tier: mockTier,
                cycle: mockCycle,
                expiresAt: expiresAt.toISOString(),
                email: email,
                machineId: machineId,
                serverTime: serverTime,
                limits: limits
            }
            
            const generatedToken = jwt.sign(payload, this.publicKey)

            // 3. Save the valid license to SQLite
            const prisma = getPrismaClient()
            await prisma.license.upsert({
                where: { id: 'singleton' },
                update: {
                    tier: mockTier,
                    cycle: mockCycle,
                    expiresAt: expiresAt,
                    signature: generatedToken,
                    lastSyncAt: new Date()
                },
                create: {
                    id: 'singleton',
                    tier: mockTier,
                    cycle: mockCycle,
                    expiresAt: expiresAt,
                    signature: generatedToken,
                    lastSyncAt: new Date()
                }
            })

            // 4. Upsert the Shop Owner into the local offline SQLite database
            const hashedPassword = await hashPassword(password)
            await prisma.user.upsert({
                where: { email: email },
                update: {
                    password: hashedPassword, 
                    name: 'Shop Owner (Cloud)',
                    role: 'SHOP_OWNER',
                    isActive: true
                },
                create: {
                    id: 'owner_' + Date.now().toString(),
                    email: email,
                    password: hashedPassword,
                    name: 'Shop Owner (Cloud)',
                    role: 'SHOP_OWNER',
                    isActive: true
                }
            })

            const status = await this.getCurrentStatus()
            return { success: true, status }

        } catch (error) {
            console.error('Activation error:', error)
            return { success: false, error: 'An unexpected error occurred during activation.' }
        }
    }

    /**
     * Checks the local SQLite database to see if the user has a valid, untampered license.
     */
    public async getCurrentStatus(): Promise<LicenseStatus> {
        // Dev mode bypass: skip license checks entirely during development
        const isDev = process.env.NODE_ENV === 'development' || process.env.NODE_ENV !== 'production'
        if (isDev) {
            return {
                isActive: true,
                tier: 'ENTERPRISE',
                cycle: 'MONTHLY',
                expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
                email: 'dev@localhost',
                limits: TIER_LIMITS.ENTERPRISE,
                serverTime: new Date().toISOString()
            }
        }

        const prisma = getPrismaClient()
        
        try {
            const license = await prisma.license.findUnique({
                where: { id: 'singleton' }
            })

            if (!license) {
                // Offline fallback: If an admin user exists in local DB, grant STARTER tier access
                const userCount = await prisma.user.count({ where: { deletedAt: null } })
                if (userCount > 0) {
                    return {
                        isActive: true,
                        tier: 'STARTER',
                        cycle: null,
                        expiresAt: null,
                        email: null,
                        limits: TIER_LIMITS.STARTER,
                        serverTime: new Date().toISOString()
                    }
                }
                return { isActive: false, tier: 'NONE', expiresAt: null, limits: TIER_LIMITS.NONE }
            }

            // Prevent offline SQLite tampering by re-verifying the signature
            let decoded: LicensePayload
            try {
                decoded = jwt.verify(license.signature, this.publicKey) as LicensePayload
            } catch (err) {
                return { isActive: false, tier: 'NONE', expiresAt: null, limits: TIER_LIMITS.NONE }
            }

            // Bind to machine ID (prevents SQLite file copying)
            const currentMachineId = MachineIdService.getMachineId();
            if (decoded.machineId !== currentMachineId) {
                console.error("Machine fingerprint mismatch! License rejected.");
                return { isActive: false, tier: 'NONE', expiresAt: null, limits: TIER_LIMITS.NONE }
            }

            // Check expiry with stored serverTime to prevent local clock manipulation
            const serverTime = new Date(decoded.serverTime);
            const localTime = new Date();
            
            // If local clock is more than 24 hours behind server time, flag it
            const timeDiff = serverTime.getTime() - localTime.getTime();
            if (timeDiff > 24 * 60 * 60 * 1000) {
                console.warn("Local clock is significantly behind server time. Using server time for expiry check.");
            }
            
            // Use whichever is later: local time or stored server time
            const timeToCheckAgainst = timeDiff > 0 ? serverTime : localTime;
            const expiresAt = new Date(decoded.expiresAt);
            const isExpired = expiresAt < timeToCheckAgainst;

            return {
                isActive: !isExpired,
                tier: isExpired ? 'NONE' : decoded.tier,
                cycle: isExpired ? null : decoded.cycle,
                expiresAt: decoded.expiresAt,
                email: decoded.email,
                limits: isExpired ? TIER_LIMITS.NONE : decoded.limits,
                serverTime: decoded.serverTime
            }
        } catch (error) {
            console.error('Failed to get license status:', error)
            return { isActive: false, tier: 'NONE', cycle: null, expiresAt: null, limits: TIER_LIMITS.NONE }
        }
    }

    /**
     * Refreshes the local license from the cloud if online.
     */
    public async refreshFromCloud(): Promise<void> {
        try {
            const status = await this.getCurrentStatus();
            if (!status.email) return; // No email means no activation to refresh

            // 1. Check Supabase for the user
            const userResult = await executeQuery('SELECT id FROM "User" WHERE email = $1', [status.email]);
            if (userResult.rows.length === 0) return;
            const cloudUserId = userResult.rows[0].id;

            // 2. Fetch latest subscription
            const subResult = await executeQuery(
                `SELECT s.*, 
                        p."maxProducts", p."maxUsers", p."maxCustomers", p."maxSuppliers",
                        p."hasReports", p."hasDiscounts", p."hasPurchaseOrders", p."hasBarcode"
                 FROM "Subscription" s 
                 LEFT JOIN "Plan" p ON s.tier = p.name 
                 WHERE s."userId" = $1 ORDER BY s."createdAt" DESC LIMIT 1`,
                [cloudUserId]
            );

            if (subResult.rows.length === 0) return;

            const subscription = subResult.rows[0];
            const mockTier = subscription.tier as LicenseTier;
            const mockCycle = subscription.cycle as BillingCycle;
            const expiresAt = new Date(subscription.expiresAt || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
            const serverTime = new Date().toISOString(); 
            const machineId = MachineIdService.getMachineId();

            const limits: TierLimits = {
                maxProducts: subscription.maxProducts ?? TIER_LIMITS[mockTier]?.maxProducts ?? 0,
                maxUsers: subscription.maxUsers ?? TIER_LIMITS[mockTier]?.maxUsers ?? 0,
                maxCustomers: subscription.maxCustomers ?? TIER_LIMITS[mockTier]?.maxCustomers ?? 0,
                maxSuppliers: subscription.maxSuppliers ?? TIER_LIMITS[mockTier]?.maxSuppliers ?? 0,
                hasReports: subscription.hasReports ?? TIER_LIMITS[mockTier]?.hasReports ?? false,
                hasDiscounts: subscription.hasDiscounts ?? TIER_LIMITS[mockTier]?.hasDiscounts ?? false,
                hasPurchaseOrders: subscription.hasPurchaseOrders ?? TIER_LIMITS[mockTier]?.hasPurchaseOrders ?? false,
                hasBarcode: subscription.hasBarcode ?? TIER_LIMITS[mockTier]?.hasBarcode ?? false,
            };

            const payload: LicensePayload = {
                tier: mockTier,
                cycle: mockCycle,
                expiresAt: expiresAt.toISOString(),
                email: status.email,
                machineId: machineId,
                serverTime: serverTime,
                limits: limits
            };
            
            const generatedToken = jwt.sign(payload, this.publicKey);
            
            const prisma = getPrismaClient()
            await prisma.license.update({
                where: { id: 'singleton' },
                data: {
                    tier: mockTier,
                    cycle: mockCycle,
                    expiresAt: expiresAt,
                    signature: generatedToken,
                    lastSyncAt: new Date()
                }
            });
        } catch (e) {
            // Silently fail if offline or error
            console.warn("Failed to refresh license from cloud:", e);
        }
    }

    /**
     * Removes the local license data.
     */
    public async deactivate(): Promise<void> {
        const prisma = getPrismaClient()
        try {
            await prisma.license.deleteMany()
        } catch (e) {
            // Ignore if it doesn't exist
        }
    }
}
