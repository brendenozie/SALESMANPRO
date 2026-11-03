import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId");

    if (!companyId) {
      return json({ success: false, message: "Company ID is required" }, 400);
    }

    const raw: any = await prisma.$runCommandRaw({
      find: "vacancies",
      filter: { companyId },
      sort: { createdAt: -1 },
    });

    let items = (raw?.cursor?.firstBatch || []).map((v: any) => ({
      id: v._id?.$oid || v.id || String(v._id),
      title: v.title || "Educator / Staff Role",
      department: v.department || "Academic",
      type: v.type || "Full-time",
      openings: v.openings ?? 1,
      status: v.status || "OPEN",
      description: v.description || "",
      deadline: v.deadline || null,
      createdAt: v.createdAt?.$date ? new Date(v.createdAt.$date).toISOString() : new Date().toISOString(),
    }));

    // If company has no vacancies recorded yet, provide seed institutional vacancies
    if (items.length === 0) {
      const defaultVacancies = [
        {
          companyId,
          title: "Senior CBC Mathematics Instructor",
          department: "Mathematics & STEM",
          type: "Full-time",
          openings: 2,
          status: "OPEN",
          description: "Leading CBC junior secondary mathematics instruction and competency assessments.",
          createdAt: new Date(),
        },
        {
          companyId,
          title: "Primary School Head Teacher",
          department: "Administration",
          type: "Full-time",
          openings: 1,
          status: "OPEN",
          description: "Administrative leadership and academic curriculum oversight.",
          createdAt: new Date(),
        },
        {
          companyId,
          title: "School Bus Driver (Grade C)",
          department: "Transport & Logistics",
          type: "Full-time",
          openings: 2,
          status: "OPEN",
          description: "Safe student transit along primary morning and evening route corridors.",
          createdAt: new Date(),
        },
        {
          companyId,
          title: "Laboratory & Safety Officer",
          department: "Science",
          type: "Full-time",
          openings: 1,
          status: "OPEN",
          description: "Managing chemical safety inventories and secondary lab practical setups.",
          createdAt: new Date(),
        },
      ];

      try {
        await prisma.$runCommandRaw({
          insert: "vacancies",
          documents: defaultVacancies,
        });

        const refreshed: any = await prisma.$runCommandRaw({
          find: "vacancies",
          filter: { companyId },
        });

        items = (refreshed?.cursor?.firstBatch || []).map((v: any) => ({
          id: v._id?.$oid || v.id || String(v._id),
          title: v.title,
          department: v.department,
          type: v.type,
          openings: v.openings ?? 1,
          status: v.status,
          description: v.description,
          deadline: v.deadline,
          createdAt: new Date().toISOString(),
        }));
      } catch (seedErr) {
        console.error("Default seed error", seedErr);
      }
    }

    return json({ success: true, data: items });
  } catch (err: any) {
    console.error("[VACANCIES_GET_ERROR]", err);
    return json({ success: false, message: err?.message || "Failed to load vacancies" }, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { companyId, title, department, type, openings, status, description, deadline } = body;

    if (!companyId || !title) {
      return json({ success: false, message: "Company ID and Title are required" }, 400);
    }

    const doc = {
      companyId,
      title,
      department: department || "General Staff",
      type: type || "Full-time",
      openings: Number(openings) || 1,
      status: status || "OPEN",
      description: description || "",
      deadline: deadline || null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result: any = await prisma.$runCommandRaw({
      insert: "vacancies",
      documents: [doc],
    });

    return json({ success: true, message: "Vacancy created successfully", data: doc }, 201);
  } catch (err: any) {
    console.error("[VACANCIES_POST_ERROR]", err);
    return json({ success: false, message: err?.message || "Failed to create vacancy" }, 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, title, department, type, openings, status, description } = body;

    if (!id) {
      return json({ success: false, message: "Vacancy ID is required" }, 400);
    }

    const updateFields: any = { updatedAt: new Date() };
    if (title !== undefined) updateFields.title = title;
    if (department !== undefined) updateFields.department = department;
    if (type !== undefined) updateFields.type = type;
    if (openings !== undefined) updateFields.openings = Number(openings);
    if (status !== undefined) updateFields.status = status;
    if (description !== undefined) updateFields.description = description;

    // Support both string IDs and Mongo ObjectIds
    let filterQuery: any = { _id: id };
    if (typeof id === "string" && id.length === 24) {
      filterQuery = {
        $or: [{ _id: { $oid: id } }, { _id: id }],
      };
    }

    await prisma.$runCommandRaw({
      update: "vacancies",
      updates: [
        {
          q: filterQuery,
          u: { $set: updateFields },
          multi: false,
        },
      ],
    });

    return json({ success: true, message: "Vacancy updated successfully" });
  } catch (err: any) {
    console.error("[VACANCIES_PATCH_ERROR]", err);
    return json({ success: false, message: err?.message || "Failed to update vacancy" }, 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return json({ success: false, message: "Vacancy ID is required" }, 400);
    }

    let filterQuery: any = { _id: id };
    if (typeof id === "string" && id.length === 24) {
      filterQuery = {
        $or: [{ _id: { $oid: id } }, { _id: id }],
      };
    }

    await prisma.$runCommandRaw({
      delete: "vacancies",
      deletes: [{ q: filterQuery, limit: 1 }],
    });

    return json({ success: true, message: "Vacancy deleted successfully" });
  } catch (err: any) {
    console.error("[VACANCIES_DELETE_ERROR]", err);
    return json({ success: false, message: err?.message || "Failed to delete vacancy" }, 500);
  }
}

