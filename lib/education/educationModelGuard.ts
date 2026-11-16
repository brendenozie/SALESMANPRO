import prisma from "@/server/db/prismadb";
import { resolveVerticalTaxonomy, EducationModelType } from "@/lib/vertical-dashboard-resolver";

export class EducationModelError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 403) {
    super(message);
    this.name = "EducationModelError";
    this.statusCode = statusCode;
  }
}

export async function resolveCompanyEducationModel(companyId: string): Promise<{
  companyId: string;
  educationModel: EducationModelType | null;
  educationModules: string[];
}> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      id: true,
      name: true,
      slug: true,
      category: true,
      variant: true,
      educationModel: true,
      educationModules: true,
    },
  });

  if (!company) {
    throw new EducationModelError("Company not found", 404);
  }

  if (company.educationModel) {
    return {
      companyId: company.id,
      educationModel: company.educationModel as EducationModelType,
      educationModules: company.educationModules || [],
    };
  }

  const taxonomy = resolveVerticalTaxonomy(company, company.slug);
  return {
    companyId: company.id,
    educationModel: taxonomy.educationModel || null,
    educationModules: company.educationModules || [],
  };
}

export async function assertEducationModel(
  companyId: string,
  allowedModels: EducationModelType[],
  featureLabel = "this feature"
) {
  const resolved = await resolveCompanyEducationModel(companyId);
  if (!resolved.educationModel || !allowedModels.includes(resolved.educationModel)) {
    throw new EducationModelError(
      `${featureLabel} is not enabled for this business model (${resolved.educationModel || "UNCLASSIFIED"}).`,
      403
    );
  }
  return resolved;
}
