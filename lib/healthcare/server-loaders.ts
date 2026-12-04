import prisma from "@/server/db/prismadb";

const pad = (n: number) => n.toString().padStart(2, "0");

export async function getClinicPatients(companyId: string) {
  const patients = await prisma.patient.findMany({
    take: 500,
    where: { user: { companyId } },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          profilePicture: true,
          gender: true,
          createdAt: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return patients.map((p) => {
    const contact = (p.contactInfo as any) || {};
    return {
      id: p.id,
      userId: p.userId,
      name: p.user?.name || "N/A",
      email: p.user?.email || "",
      phone: p.user?.phone || contact.phone || "",
      profilePicture: p.user?.profilePicture || undefined,
      dob: p.dateOfBirth ? new Date(p.dateOfBirth).toISOString().split("T")[0] : undefined,
      gender: (p.user?.gender as any) || undefined,
      createdAt: p.createdAt ? new Date(p.createdAt).toLocaleDateString() : "N/A",
    };
  });
}

export async function getClinicDoctors(companyId: string) {
  const doctors = await prisma.doctor.findMany({
    take: 200,
    where: { companyId },
    include: {
      User: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          profilePicture: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return doctors.map((d) => ({
    id: d.id,
    userId: d.userId || "",
    name: d.User?.name || "N/A",
    email: d.User?.email || "",
    phone: d.phone || d.User?.phone || "",
    bio: d.bio || "",
    address: d.address || "",
    profilePicture: d.profilePicture || d.User?.profilePicture || "",
    loginCode: d.loginCode,
    specialty: d.specialty || "General Practice",
    status: d.status,
    createdAt: d.createdAt ? new Date(d.createdAt).toLocaleDateString() : "N/A",
  }));
}

export async function getClinicAppointments(companyId: string) {
  const appointments = await prisma.appointment.findMany({
    take: 200,
    where: { companyId },
    include: {
      user: { select: { id: true, name: true } },
      doctor: { select: { id: true, User: { select: { name: true } } } },
    },
    orderBy: { date: "desc" },
  });

  return appointments.map((a) => {
    const dateObj = new Date(a.date);
    let hours = dateObj.getUTCHours();
    const minutes = pad(dateObj.getUTCMinutes());
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12 || 12;

    return {
      id: a.id,
      patientName: a.user?.name ?? "N/A",
      doctorId: a.doctorId || "",
      doctorName: a.doctor?.User?.name ?? "N/A",
      date: `${dateObj.getUTCFullYear()}-${pad(dateObj.getUTCMonth() + 1)}-${pad(dateObj.getUTCDate())}`,
      time: `${pad(hours)}:${minutes} ${ampm}`,
      status: a.status as any,
      service: a.service ?? "N/A",
      userId: a.userId,
      createdAt: a.createdAt ? new Date(a.createdAt).toISOString().split("T")[0] : "N/A",
    };
  });
}

export async function getClinicServices(companyId: string) {
  const services = await prisma.service.findMany({
    take: 200,
    where: { companyId },
    orderBy: { name: "asc" },
  });

  return services.map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description || "N/A",
    price: s.price,
    duration: s.duration,
    status: s.status as "ACTIVE" | "INACTIVE" | "ARCHIVED",
    createdAt: s.createdAt ? new Date(s.createdAt).toLocaleDateString() : "N/A",
  }));
}

export async function getClinicStaff(companyId: string) {
  const staff = await prisma.staffProfile.findMany({
    take: 200,
    where: { companyId },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          profilePicture: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return staff.map((s) => ({
    id: s.id,
    userId: s.userId || "",
    name: s.user?.name || "N/A",
    email: s.user?.email || "",
    phone: s.user?.phone || undefined,
    profilePicture: s.user?.profilePicture || undefined,
    jobTitle: s.jobTitle || "Staff",
    department: s.department || "General",
    employmentStatus: s.employmentStatus as "ACTIVE" | "ON_LEAVE" | "TERMINATED",
    startDate: s.startDate ? new Date(s.startDate).toISOString().split("T")[0] : undefined,
    createdAt: s.createdAt ? new Date(s.createdAt).toLocaleDateString() : "N/A",
  }));
}

export async function getClinicPrescriptions(companyId: string) {
  const prescriptions = await prisma.prescription.findMany({
    take: 200,
    where: { companyId },
    include: {
      patient: { include: { user: { select: { name: true } } } },
      doctor: { include: { User: { select: { name: true } } } },
    },
    orderBy: { issuedDate: "desc" },
  });

  return prescriptions.map((rx) => ({
    id: rx.id,
    patientId: rx.patientId,
    patientName: rx.patient?.user?.name || "N/A",
    doctorId: rx.doctorId,
    doctorName: rx.doctor?.User?.name || "N/A",
    medication: rx.medication,
    dosage: rx.dosage,
    instructions: rx.instructions || undefined,
    issuedDate: rx.issuedDate ? new Date(rx.issuedDate).toISOString().split("T")[0] : "N/A",
    expiryDate: rx.expiryDate ? new Date(rx.expiryDate).toISOString().split("T")[0] : undefined,
    status: rx.status as any,
    notes: rx.notes || undefined,
    createdAt: rx.createdAt ? new Date(rx.createdAt).toLocaleDateString() : "N/A",
  }));
}

export async function getClinicInvoices(companyId: string, currency = "KES") {
  const invoices = await prisma.patientInvoices.findMany({
    take: 200,
    where: { companyId },
    include: {
      patient: { select: { name: true, email: true } },
    },
    orderBy: { invoiceDate: "desc" },
  });

  return invoices.map((inv) => {
    const issued = inv.invoiceDate
      ? new Date(inv.invoiceDate).toISOString().split("T")[0]
      : "N/A";
    return {
      id: inv.id,
      userId: inv.patientId,
      userName: inv.patient?.name || "N/A",
      userEmail: inv.patient?.email || "",
      amountDue: inv.amount,
      currency,
      issuedDate: issued,
      dueDate: inv.dueDate ? new Date(inv.dueDate).toISOString().split("T")[0] : "",
      status: inv.status as any,
      lineItems: Array.isArray(inv.items) ? inv.items : [],
      notes: inv.notes || undefined,
      downloadUrl: "",
      periodStart: issued,
      periodEnd: issued,
    };
  });
}
