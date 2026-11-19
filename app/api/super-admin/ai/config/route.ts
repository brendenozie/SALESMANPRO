import { NextResponse } from "next/server";
import { superAdminAIService } from "@/lib/ai/superAdminService";
import { AIPlatformError } from "@/lib/ai/types";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

    export const GET = withApiHandler(
      async () => {
        try {
          await superAdminAIService.seedStandardProvidersAndModels();

          const [configs, actionPolicies, isKilled, routingPolicy, agentPolicies] = await Promise.all([
            superAdminAIService.getServiceConfigs(),
            superAdminAIService.getActionPolicies(),
            superAdminAIService.getGlobalKillSwitch(),
            superAdminAIService.getRoutingPolicy(),
            superAdminAIService.getAgentPolicies(),
          ]);

          return NextResponse.json({
            success: true,
            configs,
            actionPolicies,
            globalKillSwitch: isKilled,
            routingPolicy,
            agentPolicies,
          });
    } catch (error: any) {
          const status = error instanceof AIPlatformError ? error.statusCode : 500;
          console.error("[SUPER_ADMIN_AI_CONFIG_GET_ERROR]", error);
          return NextResponse.json(
            { success: false, error: "Failed to load AI configuration" },
            { status }
          );
        }
      },
      { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);

      export const POST = withApiHandler(
        async (req, context) => {
          try {
            const adminEmail = context.user?.email || "super-admin";
            const parsed_body = await parseJsonBody(req, requestPayloadSchema);
            if (!parsed_body.success) return parsed_body.response;
            const body = parsed_body.data as any;

            // 1. Toggle global kill switch
            if (typeof body.globalKillSwitch === "boolean") {
              await superAdminAIService.setGlobalKillSwitch(body.globalKillSwitch);
              return NextResponse.json({
                success: true,
                globalKillSwitch: body.globalKillSwitch,
              });
            }

            // 2. Global Intelligent Routing Policy Update
            if (body.updateRoutingPolicy) {
              const updated = await superAdminAIService.updateRoutingPolicy(
                body.updateRoutingPolicy,
                adminEmail
              );
              return NextResponse.json({ success: true, routingPolicy: updated });
            }

              // 3. Dry-Run Policy Simulation
              if (body.simulateEvaluation) {
                const result = await superAdminAIService.simulatePolicyEvaluation(body.simulateEvaluation);
                return NextResponse.json({ success: true, simulation: result });
              }

              // 4. Policy Rollback
              if (body.rollbackPolicy) {
                const rolledBack = await superAdminAIService.rollbackPolicy(adminEmail);
                return NextResponse.json({ success: true, routingPolicy: rolledBack });
              }

              // 5. Action Model Routing Assignment
              if (body.actionId && body.primaryModelId) {
                const updated = await superAdminAIService.updateActionPolicy({
                  actionId: body.actionId,
                  primaryModelId: body.primaryModelId,
                  fallbackModelId: body.fallbackModelId,
                  creditCost: typeof body.creditCost === "number" ? body.creditCost : undefined,
                  enabled: typeof body.enabled === "boolean" ? body.enabled : undefined,
                  temperature: typeof body.temperature === "number" ? body.temperature : undefined,
                  maxTokens: typeof body.maxTokens === "number" ? body.maxTokens : undefined,
                });
                return NextResponse.json({ success: true, policy: updated });
              }

              // 6. Legacy / direct serviceKey upsert
              if (body.serviceKey && (body.primaryModelId || body.modelId)) {
                const config = await superAdminAIService.upsertServiceConfig({
                  serviceKey: body.serviceKey,
                  displayName: body.displayName || body.serviceKey,
                  capability: body.capability || "TEXT",
                  primaryModelId: body.primaryModelId || body.modelId,
                  fallbackModelId: body.fallbackModelId,
                  creditCost: body.creditCost,
                  enabled: body.enabled ?? true,
                });
                return NextResponse.json({ success: true, config });
              }

              return NextResponse.json(
                { success: false, error: "Invalid configuration payload." },
                { status: 400 }
              );
            } catch (error: any) {
              const status = error instanceof AIPlatformError ? error.statusCode : 500;
              console.error("[SUPER_ADMIN_AI_CONFIG_POST_ERROR]", error);
              return NextResponse.json(
                { success: false, error: "Failed to update AI configuration" },
                { status }
              );
            }
  },
    { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
