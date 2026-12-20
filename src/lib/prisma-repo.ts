import { prisma } from "./prisma";
import type { FeeConfigData, EstablishmentAlertData as InternalAlertData } from "./db";

const FALLBACK_CLASS_PRESETS: Record<string, { name: string; level: string; tuition: number }> = {
  "class-cp1": { name: "CP1 A", level: "PRIMAIRE", tuition: 85000 },
  "class-ce2": { name: "CE2 B", level: "PRIMAIRE", tuition: 90000 },
  "class-cm2": { name: "CM2 A", level: "PRIMAIRE", tuition: 95000 },
  "class-6eme": { name: "6ème A", level: "COLLEGE", tuition: 100000 },
  "class-3eme": { name: "3ème B", level: "COLLEGE", tuition: 115000 },
  "class-tlec": { name: "Terminale C", level: "LYCEE", tuition: 125000 }
};

function inferLevelFromName(className: string): "MATERNELLE" | "PRIMAIRE" | "COLLEGE" | "LYCEE" {
  const lower = className.toLowerCase();
  if (lower.includes("mat") || lower.includes("petite") || lower.includes("moyenne") || lower.includes("grande")) {
    return "MATERNELLE";
  }
  if (lower.includes("cp") || lower.includes("ce") || lower.includes("cm")) {
    return "PRIMAIRE";
  }
  if (lower.includes("sec") || lower.includes("2nd") || lower.includes("prem") || lower.includes("1ère") || lower.includes("1ere") || lower.includes("term") || lower.includes("tle")) {
    return "LYCEE";
  }
  return "COLLEGE";
}

function parseBirthDate(val?: string): Date {
  if (!val) return new Date("2013-05-10T00:00:00Z");
  const parsed = new Date(val);
  return isNaN(parsed.getTime()) ? new Date("2013-05-10T00:00:00Z") : parsed;
}

export async function ensureAcademicYear(tenantId: string) {
  let year = await prisma.academicYear.findFirst({
    where: { tenantId, isCurrent: true }
  });
  if (!year) {
    year = await prisma.academicYear.findFirst({
      where: { tenantId },
      orderBy: { name: "desc" }
    });
    if (year) {
      year = await prisma.academicYear.update({
        where: { id: year.id },
        data: { isCurrent: true }
      });
    }
  }
  if (!year) {
    const now = new Date();
    const y = now.getFullYear();
    const startYear = now.getMonth() >= 7 ? y : y - 1;
    const endYear = startYear + 1;
    year = await prisma.academicYear.create({
      data: {
        tenantId,
        name: `${startYear}-${endYear}`,
        isCurrent: true,
        startDate: new Date(`${startYear}-09-15T00:00:00Z`),
        endDate: new Date(`${endYear}-06-30T00:00:00Z`)
      }
    });
  }
  return year;
}

export async function getAcademicYearsFromDb(tenantId: string) {
  const current = await ensureAcademicYear(tenantId);
  const list = await prisma.academicYear.findMany({
    where: { tenantId },
    orderBy: { name: "desc" }
  });
  return {
    currentYear: current,
    academicYears: list
  };
}

export async function switchOrCreateAcademicYearInDb(tenantId: string, rawName: string) {
  const cleanName = (rawName || "").trim();
  const match = cleanName.match(/^(\d{4})-(\d{4})$/);
  if (!match) {
    throw new Error("Format d'année scolaire invalide. Utilisez le format AAAA-AAAA (ex : 2026-2027).");
  }
  const startYear = Number(match[1]);
  const endYear = Number(match[2]);
  if (endYear !== startYear + 1 || startYear < 2020 || endYear > 2050) {
    throw new Error("Année scolaire incohérente (exemple valide : 2026-2027).");
  }

  const prevCurrent = await prisma.academicYear.findFirst({
    where: { tenantId, isCurrent: true }
  });

  await prisma.academicYear.updateMany({
    where: { tenantId },
    data: { isCurrent: false }
  });

  let target = await prisma.academicYear.findFirst({
    where: { tenantId, name: cleanName }
  });

  if (target) {
    target = await prisma.academicYear.update({
      where: { id: target.id },
      data: { isCurrent: true }
    });
  } else {
    target = await prisma.academicYear.create({
      data: {
        tenantId,
        name: cleanName,
        isCurrent: true,
        startDate: new Date(`${startYear}-09-15T00:00:00Z`),
        endDate: new Date(`${endYear}-06-30T00:00:00Z`)
      }
    });
  }

  // Si la nouvelle année n'a pas encore de classes, cloner la structure de l'année précédente
  const targetClassesCount = await prisma.class.count({
    where: { tenantId, academicYearId: target.id }
  });

  if (targetClassesCount === 0) {
    const sourceClasses = await prisma.class.findMany({
      where: prevCurrent ? { tenantId, academicYearId: prevCurrent.id } : { tenantId }
    });
    if (sourceClasses.length > 0) {
      await prisma.class.createMany({
        data: sourceClasses.map(c => ({
          tenantId,
          academicYearId: target!.id,
          name: c.name,
          level: c.level,
          capacity: c.capacity,
          monthlyTuition: c.monthlyTuition
        }))
      });
    }
  }

  return await getAcademicYearsFromDb(tenantId);
}

// =========================================================================
// CLASSES
// =========================================================================

export async function getClassesFromDb(tenantId: string) {
  const currentYear = await ensureAcademicYear(tenantId);

  let classes = await prisma.class.findMany({
    where: { tenantId, academicYearId: currentYear.id },
    include: {
      enrollments: {
        where: { status: "ACTIVE", academicYearId: currentYear.id },
        include: {
          student: {
            include: {
              invoices: {
                where: { academicYearId: currentYear.id },
                take: 1,
                orderBy: { createdAt: "desc" }
              }
            }
          }
        }
      }
    },
    orderBy: { name: "asc" }
  });

  if (classes.length === 0) {
    classes = await prisma.class.findMany({
      where: { tenantId },
      include: {
        enrollments: {
          where: { status: "ACTIVE" },
          include: {
            student: {
              include: {
                invoices: { take: 1, orderBy: { createdAt: "desc" } }
              }
            }
          }
        }
      },
      orderBy: { name: "asc" }
    });
  }

  return classes.map(cls => {
    const activeStudents = cls.enrollments.filter(e => e.student && e.student.isActive);
    let totalExpected = 0;
    let totalCollected = 0;
    activeStudents.forEach(e => {
      const inv = e.student.invoices[0];
      if (inv) {
        totalExpected += inv.finalAmount;
        totalCollected += inv.paidAmount;
      }
    });

    return {
      id: cls.id,
      tenantId: cls.tenantId,
      name: cls.name,
      level: cls.level,
      capacity: cls.capacity,
      monthlyTuition: cls.monthlyTuition,
      studentCount: activeStudents.length,
      totalExpected,
      totalCollected
    };
  });
}

export async function createClassInDb(tenantId: string, data: {
  name: string;
  level: string;
  capacity?: number;
  monthlyTuition?: number;
}) {
  const year = await ensureAcademicYear(tenantId);
  return await prisma.class.create({
    data: {
      tenantId,
      academicYearId: year.id,
      name: data.name.trim(),
      level: data.level,
      capacity: Number(data.capacity) || 45,
      monthlyTuition: Number(data.monthlyTuition) || 95000
    }
  });
}

export async function batchCreateClassesInDb(
  tenantId: string,
  levelName: string,
  levelCategory: string,
  divisions: string[],
  capacityPerClass: number,
  tuition?: number
) {
  const year = await ensureAcademicYear(tenantId);
  const existing = await prisma.class.findMany({ where: { tenantId, academicYearId: year.id } });
  const created = [];

  for (const div of divisions) {
    const fullClassName = `${levelName} ${div}`.trim();
    const already = existing.find(c => c.name.toLowerCase() === fullClassName.toLowerCase());
    if (!already) {
      const cls = await prisma.class.create({
        data: {
          tenantId,
          academicYearId: year.id,
          name: fullClassName,
          level: levelCategory,
          capacity: capacityPerClass || 45,
          monthlyTuition: tuition || (levelCategory === "LYCEE" ? 125000 : levelCategory === "COLLEGE" ? 105000 : 85000)
        }
      });
      created.push(cls);
    }
  }
  return created;
}

export async function updateClassInDb(tenantId: string, classId: string, data: {
  name?: string;
  level?: string;
  capacity?: number;
  monthlyTuition?: number;
}) {
  const existing = await prisma.class.findFirst({ where: { id: classId, tenantId } });
  if (!existing) return null;

  return await prisma.class.update({
    where: { id: classId },
    data: {
      ...(data.name !== undefined ? { name: data.name.trim() } : {}),
      ...(data.level !== undefined ? { level: data.level } : {}),
      ...(data.capacity !== undefined ? { capacity: Number(data.capacity) } : {}),
      ...(data.monthlyTuition !== undefined ? { monthlyTuition: Number(data.monthlyTuition) } : {})
    }
  });
}

export async function deleteClassInDb(tenantId: string, classId: string): Promise<boolean> {
  const existing = await prisma.class.findFirst({ where: { id: classId, tenantId } });
  if (!existing) return false;
  await prisma.class.delete({ where: { id: classId } });
  return true;
}

// =========================================================================
// ÉLÈVES & PARENTS
// =========================================================================

function mapPrismaStudent(student: any) {
  const enrollment = student.enrollments?.[0];
  const cls = enrollment?.class;
  const parent = student.parentLinks?.[0]?.parent;
  const invoice = student.invoices?.[0];

  return {
    id: student.id,
    tenantId: student.tenantId,
    matricule: student.matricule,
    firstName: student.firstName,
    lastName: student.lastName,
    gender: student.gender as "M" | "F",
    birthDate: student.birthDate ? student.birthDate.toISOString().split("T")[0] : "2013-05-10",
    birthPlace: student.birthPlace || "Lomé",
    classId: cls?.id || "",
    className: cls?.name || "Non assigné",
    parentId: parent?.id || "",
    parentName: parent?.fullName || "Inconnu",
    parentPhone: parent?.phone || "",
    address: student.address || "Lomé, Togo",
    isActive: student.isActive,
    totalDue: invoice ? invoice.finalAmount : 0,
    totalPaid: invoice ? invoice.paidAmount : 0,
    balanceRemaining: invoice ? invoice.balanceAmount : 0,
    status: invoice ? invoice.status : "UNPAID",
    invoiceId: invoice?.id
  };
}

export async function getStudentsFromDb(tenantId: string, search?: string | null, classId?: string | null) {
  const currentYear = await ensureAcademicYear(tenantId);

  const rows = await prisma.student.findMany({
    where: {
      tenantId,
      isActive: true,
      enrollments: {
        some: {
          academicYearId: currentYear.id,
          status: "ACTIVE"
        }
      }
    },
    include: {
      enrollments: {
        where: { academicYearId: currentYear.id },
        include: { class: true },
        orderBy: { createdAt: "desc" },
        take: 1
      },
      parentLinks: {
        include: { parent: true },
        take: 1
      },
      invoices: {
        where: { academicYearId: currentYear.id },
        orderBy: { createdAt: "desc" },
        take: 1
      }
    },
    orderBy: { createdAt: "desc" }
  });

  let mapped = rows.map(mapPrismaStudent);

  if (search) {
    const q = search.toLowerCase();
    mapped = mapped.filter(
      s =>
        s.firstName.toLowerCase().includes(q) ||
        s.lastName.toLowerCase().includes(q) ||
        s.matricule.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q)
    );
  }

  if (classId) {
    mapped = mapped.filter(s => s.classId === classId);
  }

  return mapped;
}

export async function getStudentByIdFromDb(id: string, tenantId: string) {
  const row = await prisma.student.findFirst({
    where: { id, tenantId, isActive: true },
    include: {
      enrollments: {
        include: { class: true },
        orderBy: { createdAt: "desc" },
        take: 1
      },
      parentLinks: {
        include: { parent: true },
        take: 1
      },
      invoices: {
        orderBy: { createdAt: "desc" },
        take: 1
      }
    }
  });
  return row ? mapPrismaStudent(row) : null;
}

async function generateUniqueMatricule(tenantId: string, estCode: string, offset: number = 0): Promise<string> {
  const prefix = (estCode || "SCH").split("-")[0] || "SCH";
  const year = new Date().getFullYear();
  const count = await prisma.student.count({ where: { tenantId } });
  const baseSeq = count + 1 + offset;
  const candidate = `MAT-${year}-${prefix}-${baseSeq.toString().padStart(3, "0")}`;
  const exists = await prisma.student.findUnique({ where: { matricule: candidate } });
  if (!exists) return candidate;
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `MAT-${year}-${prefix}-${baseSeq}-${suffix}`;
}

async function generateUniqueInvoiceNumber(tenantId: string, estCode: string, offset: number = 0): Promise<string> {
  const prefix = (estCode || "SCH").replace(/[^A-Z0-9]/gi, "").toUpperCase() || "SCH";
  const year = new Date().getFullYear();
  const count = await prisma.studentInvoice.count({ where: { tenantId } });
  const baseSeq = count + 1 + offset;
  const candidate = `FAC-${year}-${prefix}-${baseSeq.toString().padStart(4, "0")}`;
  const exists = await prisma.studentInvoice.findUnique({ where: { invoiceNumber: candidate } });
  if (!exists) return candidate;
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `FAC-${year}-${prefix}-${baseSeq}-${suffix}`;
}

export async function createStudentInDb(data: {
  tenantId: string;
  firstName: string;
  lastName: string;
  gender: "M" | "F";
  birthDate: string;
  birthPlace: string;
  classId: string;
  parentName: string;
  parentPhone: string;
  parentEmail?: string;
  address: string;
}) {
  const { tenantId } = data;
  const est = await prisma.establishment.findUnique({ where: { id: tenantId } });
  const estCode = est?.code || "SCH";
  const year = await ensureAcademicYear(tenantId);

  // Résoudre la classe dans PostgreSQL (ou la créer à partir du preset si nécessaire)
  let cls = await prisma.class.findFirst({ where: { id: data.classId, tenantId } });
  if (!cls) {
    const preset = FALLBACK_CLASS_PRESETS[data.classId];
    if (preset) {
      cls = await prisma.class.findFirst({
        where: { tenantId, name: preset.name }
      });
      if (!cls) {
        cls = await prisma.class.create({
          data: {
            tenantId,
            academicYearId: year.id,
            name: preset.name,
            level: preset.level,
            capacity: 45,
            monthlyTuition: preset.tuition
          }
        });
      }
    }
  }
  if (!cls) {
    cls = await prisma.class.findFirst({ where: { tenantId } });
  }
  if (!cls) {
    cls = await prisma.class.create({
      data: {
        tenantId,
        academicYearId: year.id,
        name: "6ème A",
        level: "COLLEGE",
        capacity: 45,
        monthlyTuition: 100000
      }
    });
  }

  // Rechercher ou créer le parent
  const cleanPhone = data.parentPhone.trim();
  let parent = cleanPhone
    ? await prisma.parent.findFirst({ where: { tenantId, phone: cleanPhone } })
    : null;

  if (!parent) {
    parent = await prisma.parent.create({
      data: {
        tenantId,
        fullName: data.parentName.trim(),
        relationship: "Parent d'élève",
        phone: cleanPhone,
        email: data.parentEmail?.trim() || null
      }
    });
  }

  const matricule = await generateUniqueMatricule(tenantId, estCode);
  const invoiceNumber = await generateUniqueInvoiceNumber(tenantId, estCode);
  const baseTuition = cls.monthlyTuition || 100000;

  const student = await prisma.student.create({
    data: {
      tenantId,
      matricule,
      firstName: data.firstName.trim(),
      lastName: data.lastName.trim().toUpperCase(),
      gender: data.gender || "M",
      birthDate: parseBirthDate(data.birthDate),
      birthPlace: data.birthPlace || "Lomé",
      address: data.address || "Lomé, Togo",
      isActive: true,
      enrollments: {
        create: {
          classId: cls.id,
          academicYearId: year.id,
          status: "ACTIVE"
        }
      },
      parentLinks: {
        create: {
          parentId: parent.id
        }
      },
      invoices: {
        create: {
          tenantId,
          academicYearId: year.id,
          invoiceNumber,
          totalAmount: baseTuition,
          discountAmount: 0,
          finalAmount: baseTuition,
          paidAmount: 0,
          balanceAmount: baseTuition,
          status: "UNPAID",
          dueDate: new Date("2025-02-15T00:00:00Z"),
          items: {
            create: [
              { description: "Scolarité Tranche 1 (30%)", amount: Math.round(baseTuition * 0.3), dueDate: new Date("2024-10-15T00:00:00Z") },
              { description: "Scolarité Tranche 2 (40%)", amount: Math.round(baseTuition * 0.4), dueDate: new Date("2024-12-15T00:00:00Z") },
              { description: "Scolarité Tranche 3 (30%)", amount: baseTuition - Math.round(baseTuition * 0.3) - Math.round(baseTuition * 0.4), dueDate: new Date("2025-02-15T00:00:00Z") }
            ]
          }
        }
      }
    },
    include: {
      enrollments: { include: { class: true }, take: 1 },
      parentLinks: { include: { parent: true }, take: 1 },
      invoices: { take: 1 }
    }
  });

  return mapPrismaStudent(student);
}

export async function bulkCreateStudentsInDb(
  tenantId: string,
  items: {
    className: string;
    academicYear?: string;
    matricule?: string;
    lastName: string;
    firstName: string;
    gender?: "M" | "F";
    birthDate?: string;
    parentName?: string;
    parentPhone?: string;
    tuitionAmount?: number;
  }[]
) {
  const est = await prisma.establishment.findUnique({ where: { id: tenantId } });
  const estCode = est?.code || "SCH";
  const year = await ensureAcademicYear(tenantId);

  const existingClasses = await prisma.class.findMany({ where: { tenantId, academicYearId: year.id } });
  const existingParents = await prisma.parent.findMany({ where: { tenantId } });

  const created = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const cleanLastName = (item.lastName || "").trim().toUpperCase();
    const cleanFirstName = (item.firstName || "").trim();
    if (!cleanLastName && !cleanFirstName) continue;

    const rawClassName = (item.className || "6ème A").trim();
    let cls = existingClasses.find(c => c.name.toLowerCase() === rawClassName.toLowerCase());
    if (!cls) {
      cls = await prisma.class.create({
        data: {
          tenantId,
          academicYearId: year.id,
          name: rawClassName,
          level: inferLevelFromName(rawClassName),
          capacity: 45,
          monthlyTuition: Number(item.tuitionAmount) || 100000
        }
      });
      existingClasses.push(cls);
    }

    const cleanPhone = (item.parentPhone || "").trim();
    const cleanParentName = (item.parentName || `Parent de ${cleanLastName || cleanFirstName}`).trim();
    let parent = cleanPhone
      ? existingParents.find(p => p.phone === cleanPhone)
      : existingParents.find(p => p.fullName.toLowerCase() === cleanParentName.toLowerCase());

    if (!parent) {
      parent = await prisma.parent.create({
        data: {
          tenantId,
          fullName: cleanParentName,
          relationship: "Parent / Tuteur",
          phone: cleanPhone
        }
      });
      existingParents.push(parent);
    }

    let matricule = item.matricule && item.matricule.trim()
      ? item.matricule.trim()
      : await generateUniqueMatricule(tenantId, estCode, i);

    const existingMat = await prisma.student.findUnique({ where: { matricule } });
    if (existingMat) {
      matricule = `${matricule}-${Math.floor(100 + Math.random() * 900)}`;
    }

    const invoiceNumber = await generateUniqueInvoiceNumber(tenantId, estCode, i);
    const tuition = Number(item.tuitionAmount) > 0 ? Number(item.tuitionAmount) : (cls.monthlyTuition || 100000);
    const t1 = Math.round(tuition * 0.4);
    const t2 = Math.round(tuition * 0.35);
    const t3 = tuition - t1 - t2;

    const student = await prisma.student.create({
      data: {
        tenantId,
        matricule,
        lastName: cleanLastName || "ÉLÈVE",
        firstName: cleanFirstName || "Sans prénom",
        gender: item.gender?.toUpperCase() === "F" ? "F" : "M",
        birthDate: parseBirthDate(item.birthDate),
        birthPlace: "Lomé",
        address: "Lomé, Togo",
        isActive: true,
        enrollments: {
          create: {
            classId: cls.id,
            academicYearId: year.id,
            status: "ACTIVE"
          }
        },
        parentLinks: {
          create: {
            parentId: parent.id
          }
        },
        invoices: {
          create: {
            tenantId,
            academicYearId: year.id,
            invoiceNumber,
            totalAmount: tuition,
            discountAmount: 0,
            finalAmount: tuition,
            paidAmount: 0,
            balanceAmount: tuition,
            status: "UNPAID",
            dueDate: new Date("2025-02-15T00:00:00Z"),
            items: {
              create: [
                { description: "Scolarité Tranche 1 (40%)", amount: t1, dueDate: new Date("2024-10-15T00:00:00Z") },
                { description: "Scolarité Tranche 2 (35%)", amount: t2, dueDate: new Date("2024-12-15T00:00:00Z") },
                { description: "Scolarité Tranche 3 (25%)", amount: t3, dueDate: new Date("2025-02-15T00:00:00Z") }
              ]
            }
          }
        }
      },
      include: {
        enrollments: { include: { class: true }, take: 1 },
        parentLinks: { include: { parent: true }, take: 1 },
        invoices: { take: 1 }
      }
    });

    created.push(mapPrismaStudent(student));
  }

  return { count: created.length, created };
}

// =========================================================================
// PAIEMENTS, FACTURES & REÇUS
// =========================================================================

export async function getPaymentsFromDb(tenantId: string) {
  const currentYear = await ensureAcademicYear(tenantId);

  const rows = await prisma.paymentTransaction.findMany({
    where: {
      tenantId,
      allocations: {
        some: {
          invoice: {
            academicYearId: currentYear.id
          }
        }
      }
    },
    include: {
      student: {
        include: {
          enrollments: {
            where: { academicYearId: currentYear.id },
            include: { class: true },
            orderBy: { createdAt: "desc" },
            take: 1
          }
        }
      },
      receivedBy: { select: { fullName: true } },
      allocations: { take: 1 }
    },
    orderBy: { paymentDate: "desc" }
  });

  return rows.map(p => ({
    id: p.id,
    tenantId: p.tenantId,
    studentId: p.studentId,
    invoiceId: p.allocations[0]?.invoiceId || "",
    receiptNumber: p.receiptNumber,
    idempotencyKey: p.idempotencyKey,
    amount: p.amount,
    paymentMethod: p.paymentMethod,
    referenceNumber: p.referenceNumber || "GUICHET",
    receivedByUserId: p.receivedById,
    receivedByName: p.receivedBy?.fullName || "Service Caisse",
    payerName: p.payerName || "Parent d'élève",
    payerPhone: p.payerPhone || "",
    notes: p.notes || "",
    status: p.status,
    paymentDate: p.paymentDate.toISOString(),
    studentName: p.student ? `${p.student.lastName} ${p.student.firstName}` : "Élève Inconnu",
    matricule: p.student?.matricule || "N/A",
    className: p.student?.enrollments?.[0]?.class?.name || "N/A"
  }));
}

export async function getPaymentByIdFromDb(id: string, tenantId?: string | null) {
  const p = await prisma.paymentTransaction.findFirst({
    where: {
      id,
      ...(tenantId ? { tenantId } : {})
    },
    include: {
      student: {
        include: {
          enrollments: { include: { class: true }, orderBy: { createdAt: "desc" }, take: 1 },
          parentLinks: { take: 1 }
        }
      },
      establishment: true,
      receivedBy: { select: { fullName: true } },
      allocations: { include: { invoice: true }, take: 1 }
    }
  });

  if (!p) return null;

  const inv = p.allocations[0]?.invoice;
  return {
    id: p.id,
    tenantId: p.tenantId,
    studentId: p.studentId,
    parentId: p.student?.parentLinks?.[0]?.parentId || null,
    invoiceId: inv?.id || "",
    receiptNumber: p.receiptNumber,
    idempotencyKey: p.idempotencyKey,
    amount: p.amount,
    paymentMethod: p.paymentMethod,
    referenceNumber: p.referenceNumber || "GUICHET",
    receivedByUserId: p.receivedById,
    receivedByName: p.receivedBy?.fullName || "Service Caisse",
    payerName: p.payerName || "Parent d'élève",
    payerPhone: p.payerPhone || "",
    notes: p.notes || "",
    status: p.status,
    paymentDate: p.paymentDate.toISOString(),
    studentName: p.student ? `${p.student.lastName} ${p.student.firstName}` : "Inconnu",
    matricule: p.student?.matricule || "N/A",
    className: p.student?.enrollments?.[0]?.class?.name || "N/A",
    establishment: p.establishment,
    remainingBalance: inv ? inv.balanceAmount : 0,
    totalAmount: inv ? inv.finalAmount : p.amount
  };
}

export async function processPaymentInDb(params: {
  tenantId: string;
  studentId: string;
  amount: number;
  paymentMethod: "ESPECES" | "TMONEY" | "FLOOZ" | "VIREMENT" | "CHEQUE";
  referenceNumber?: string;
  receivedByUserId: string;
  receivedByName: string;
  payerName?: string;
  payerPhone?: string;
  notes?: string;
  idempotencyKey?: string;
}) {
  const { tenantId, studentId, amount, paymentMethod, referenceNumber, receivedByUserId, receivedByName, notes } = params;

  if (amount <= 0) {
    return { success: false, error: "Le montant du versement doit être supérieur à 0 FCFA." };
  }

  const est = await prisma.establishment.findUnique({ where: { id: tenantId } });
  if (!est) return { success: false, error: "Établissement introuvable." };
  if (est.status === "SUSPENDED") {
    return { success: false, error: "Cet établissement est actuellement suspendu. Opérations financières bloquées." };
  }

  const idempKey = params.idempotencyKey || `idem-${tenantId}-${Date.now()}-${Math.random()}`;
  const existingPay = await prisma.paymentTransaction.findUnique({
    where: { idempotencyKey: idempKey },
    include: { allocations: { include: { invoice: true }, take: 1 } }
  });
  if (existingPay) {
    return {
      success: true,
      payment: existingPay,
      newBalance: existingPay.allocations[0]?.invoice?.balanceAmount
    };
  }

  const invoice = await prisma.studentInvoice.findFirst({
    where: { studentId, tenantId },
    orderBy: { createdAt: "desc" }
  });
  if (!invoice) {
    return { success: false, error: "Facture scolaire introuvable pour cet élève." };
  }

  const roundedAmount = Math.round(amount);
  if (roundedAmount > invoice.balanceAmount) {
    return {
      success: false,
      error: `Le montant versé (${roundedAmount} FCFA) dépasse le solde restant dû (${invoice.balanceAmount} FCFA).`
    };
  }

  // S'assurer que receivedById correspond à un User existant en PostgreSQL
  let validReceiverId = receivedByUserId;
  const receiverExists = await prisma.user.findUnique({ where: { id: receivedByUserId } });
  if (!receiverExists) {
    const fallbackUser = await prisma.user.findFirst({ where: { tenantId, isActive: true } });
    if (!fallbackUser) {
      return { success: false, error: "Aucun compte utilisateur valide trouvé pour signer l'encaissement." };
    }
    validReceiverId = fallbackUser.id;
  }

  const newPaid = invoice.paidAmount + roundedAmount;
  const newBalance = invoice.finalAmount - newPaid;
  const newStatus = newBalance === 0 ? "PAID" : "PARTIAL";

  const payCount = await prisma.paymentTransaction.count({ where: { tenantId } });
  const seqNum = (payCount + 1).toString().padStart(4, "0");
  const currentYear = new Date().getFullYear();
  let receiptNumber = `REC-${currentYear}-${est.code}-${seqNum}`;
  const existingRec = await prisma.paymentTransaction.findUnique({ where: { receiptNumber } });
  if (existingRec) {
    receiptNumber = `REC-${currentYear}-${est.code}-${seqNum}-${Math.floor(100 + Math.random() * 900)}`;
  }

  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: { parentLinks: { include: { parent: true }, take: 1 } }
  });
  const parent = student?.parentLinks?.[0]?.parent;

  const newPayment = await prisma.$transaction(async tx => {
    await tx.studentInvoice.update({
      where: { id: invoice.id },
      data: {
        paidAmount: newPaid,
        balanceAmount: newBalance,
        status: newStatus
      }
    });

    const createdPay = await tx.paymentTransaction.create({
      data: {
        tenantId,
        studentId,
        receivedById: validReceiverId,
        receiptNumber,
        idempotencyKey: idempKey,
        amount: roundedAmount,
        paymentMethod,
        referenceNumber: referenceNumber || (paymentMethod === "ESPECES" ? "GUICHET" : "N/A"),
        payerName: params.payerName || parent?.fullName || "Parent d'élève",
        payerPhone: params.payerPhone || parent?.phone || "",
        notes: notes || null,
        status: "VALIDATED",
        allocations: {
          create: {
            invoiceId: invoice.id,
            allocatedAmount: roundedAmount
          }
        },
        receipt: {
          create: {
            tenantId,
            studentId,
            receiptNumber
          }
        }
      }
    });

    await tx.auditLog.create({
      data: {
        tenantId,
        userId: validReceiverId,
        action: "PAYMENT_CREATED",
        entityType: "PaymentTransaction",
        entityId: createdPay.id,
        details: `Encaissement de ${roundedAmount} FCFA pour ${student?.lastName || ""} ${student?.firstName || ""}. Reçu: ${receiptNumber}. Nouveau solde: ${newBalance} FCFA.`
      }
    });

    return createdPay;
  });

  return {
    success: true,
    payment: {
      id: newPayment.id,
      tenantId: newPayment.tenantId,
      studentId: newPayment.studentId,
      invoiceId: invoice.id,
      receiptNumber: newPayment.receiptNumber,
      idempotencyKey: newPayment.idempotencyKey,
      amount: newPayment.amount,
      paymentMethod: newPayment.paymentMethod,
      referenceNumber: newPayment.referenceNumber || "GUICHET",
      receivedByUserId: validReceiverId,
      receivedByName,
      payerName: newPayment.payerName || "Parent d'élève",
      payerPhone: newPayment.payerPhone || "",
      notes: newPayment.notes || "",
      status: newPayment.status,
      paymentDate: newPayment.paymentDate.toISOString()
    },
    newBalance
  };
}

// =========================================================================
// ESPACE PARENTS & WHATSAPP OTP
// =========================================================================

export async function findParentWithChildrenFromDb(phoneInput: string) {
  const digits = (phoneInput || "").replace(/\D/g, "");
  if (!digits) return { parent: null, children: [] };
  const last8 = digits.slice(-8);

  const parents = await prisma.parent.findMany({
    include: {
      studentLinks: {
        include: {
          student: {
            include: {
              enrollments: { include: { class: true }, orderBy: { createdAt: "desc" }, take: 1 },
              invoices: { orderBy: { createdAt: "desc" }, take: 1 },
              payments: { orderBy: { paymentDate: "desc" } }
            }
          }
        }
      }
    }
  });

  for (const p of parents) {
    const pDigits = (p.phone || "").replace(/\D/g, "");
    const pSecDigits = (p.phoneSecondary || "").replace(/\D/g, "");
    const matches =
      (last8.length >= 8 && (pDigits.endsWith(last8) || pSecDigits.endsWith(last8))) ||
      digits === pDigits;

    if (matches) {
      const activeChildren = p.studentLinks
        .map(l => l.student)
        .filter(s => s && s.isActive);

      if (activeChildren.length > 0) {
        return {
          parent: {
            id: p.id,
            tenantId: p.tenantId,
            fullName: p.fullName,
            relationship: p.relationship,
            phone: p.phone,
            phoneSecondary: p.phoneSecondary || undefined,
            email: p.email || undefined
          },
          children: activeChildren.map(child => {
            const cls = child.enrollments?.[0]?.class;
            const inv = child.invoices?.[0];
            return {
              id: child.id,
              tenantId: child.tenantId,
              matricule: child.matricule,
              firstName: child.firstName,
              lastName: child.lastName,
              gender: child.gender,
              birthDate: child.birthDate.toISOString().split("T")[0],
              classId: cls?.id || "",
              className: cls?.name || "N/A",
              parentId: p.id,
              invoice: inv
                ? {
                    id: inv.id,
                    invoiceNumber: inv.invoiceNumber,
                    totalAmount: inv.totalAmount,
                    discountAmount: inv.discountAmount,
                    finalAmount: inv.finalAmount,
                    paidAmount: inv.paidAmount,
                    balanceAmount: inv.balanceAmount,
                    status: inv.status,
                    dueDate: inv.dueDate.toISOString().split("T")[0]
                  }
                : null,
              payments: (child.payments || []).map(pay => ({
                id: pay.id,
                receiptNumber: pay.receiptNumber,
                amount: pay.amount,
                paymentMethod: pay.paymentMethod,
                paymentDate: pay.paymentDate.toISOString(),
                status: pay.status
              }))
            };
          })
        };
      }
    }
  }

  return { parent: null, children: [] };
}

export async function getParentChildrenFromDb(parentId: string, tenantId: string) {
  const links = await prisma.parentStudent.findMany({
    where: { parentId },
    include: {
      student: {
        include: {
          enrollments: { include: { class: true }, orderBy: { createdAt: "desc" }, take: 1 },
          invoices: { orderBy: { createdAt: "desc" }, take: 1 },
          payments: { orderBy: { paymentDate: "desc" } }
        }
      }
    }
  });

  return links
    .map(l => l.student)
    .filter(s => s && s.tenantId === tenantId && s.isActive)
    .map(child => {
      const cls = child.enrollments?.[0]?.class;
      const inv = child.invoices?.[0];
      return {
        id: child.id,
        tenantId: child.tenantId,
        matricule: child.matricule,
        firstName: child.firstName,
        lastName: child.lastName,
        gender: child.gender,
        birthDate: child.birthDate.toISOString().split("T")[0],
        classId: cls?.id || "",
        className: cls?.name || "N/A",
        parentId,
        invoice: inv
          ? {
              id: inv.id,
              invoiceNumber: inv.invoiceNumber,
              totalAmount: inv.totalAmount,
              discountAmount: inv.discountAmount,
              finalAmount: inv.finalAmount,
              paidAmount: inv.paidAmount,
              balanceAmount: inv.balanceAmount,
              status: inv.status,
              dueDate: inv.dueDate.toISOString().split("T")[0]
            }
          : null,
        payments: (child.payments || []).map(pay => ({
          id: pay.id,
          receiptNumber: pay.receiptNumber,
          amount: pay.amount,
          paymentMethod: pay.paymentMethod,
          paymentDate: pay.paymentDate.toISOString(),
          status: pay.status
        }))
      };
    });
}

// =========================================================================
// GRILLES DE FRAIS & ALERTES INTERNES (Stockage persistant via AuditLog JSON)
// =========================================================================

export async function getFeesFromDb(tenantId: string): Promise<FeeConfigData[]> {
  const logs = await prisma.auditLog.findMany({
    where: { tenantId, entityType: "FEE_CONFIG" },
    orderBy: { createdAt: "desc" }
  });

  const list: FeeConfigData[] = [];
  for (const log of logs) {
    if (!log.details) continue;
    try {
      const parsed = JSON.parse(log.details) as FeeConfigData;
      list.push(parsed);
    } catch (e) {}
  }
  return list;
}

export async function saveFeeInDb(tenantId: string, data: {
  id?: string;
  name: string;
  level: "MATERNELLE" | "PRIMAIRE" | "COLLEGE" | "LYCEE" | "TOUS";
  academicYear: string;
  paymentMode: "TRANCHE" | "MENSUEL" | "ANNUEL" | "MIXTE";
  annualAmount: number;
  monthlyAmount: number;
  discountAnnual: number;
  tranches?: { trancheNumber: number; name: string; percentage: number; amount: number; dueDate: string }[];
}): Promise<FeeConfigData> {
  const defaultTranches = data.tranches || [
    { trancheNumber: 1, name: "Tranche 1 (Rentrée)", percentage: 40, amount: Math.round(data.annualAmount * 0.4), dueDate: "2024-10-15" },
    { trancheNumber: 2, name: "Tranche 2 (Trimestre 2)", percentage: 35, amount: Math.round(data.annualAmount * 0.35), dueDate: "2024-12-15" },
    { trancheNumber: 3, name: "Tranche 3 (Trimestre 3)", percentage: 25, amount: data.annualAmount - Math.round(data.annualAmount * 0.4) - Math.round(data.annualAmount * 0.35), dueDate: "2025-02-15" }
  ];

  if (data.id) {
    const existingLog = await prisma.auditLog.findFirst({
      where: { tenantId, entityType: "FEE_CONFIG", entityId: data.id }
    });
    if (existingLog) {
      const updatedObj: FeeConfigData = {
        id: data.id,
        tenantId,
        name: data.name,
        level: data.level,
        academicYear: data.academicYear,
        paymentMode: data.paymentMode,
        annualAmount: data.annualAmount,
        monthlyAmount: data.monthlyAmount,
        discountAnnual: data.discountAnnual,
        tranches: defaultTranches,
        isActive: true,
        createdAt: existingLog.createdAt.toISOString()
      };
      await prisma.auditLog.update({
        where: { id: existingLog.id },
        data: { details: JSON.stringify(updatedObj) }
      });
      return updatedObj;
    }
  }

  const feeId = data.id || `fee-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const createdObj: FeeConfigData = {
    id: feeId,
    tenantId,
    name: data.name,
    level: data.level,
    academicYear: data.academicYear,
    paymentMode: data.paymentMode,
    annualAmount: data.annualAmount,
    monthlyAmount: data.monthlyAmount,
    discountAnnual: data.discountAnnual,
    tranches: defaultTranches,
    isActive: true,
    createdAt: new Date().toISOString()
  };

  await prisma.auditLog.create({
    data: {
      tenantId,
      action: "FEE_CONFIG_SAVED",
      entityType: "FEE_CONFIG",
      entityId: feeId,
      details: JSON.stringify(createdObj)
    }
  });

  return createdObj;
}

export async function deleteFeeInDb(tenantId: string, feeId: string): Promise<boolean> {
  const res = await prisma.auditLog.deleteMany({
    where: { tenantId, entityType: "FEE_CONFIG", entityId: feeId }
  });
  return res.count > 0;
}

export async function getAlertsFromDb(tenantId: string, role?: string, viewerKey?: string): Promise<InternalAlertData[]> {
  const logs = await prisma.auditLog.findMany({
    where: { tenantId, entityType: "INTERNAL_ALERT" },
    orderBy: { createdAt: "desc" }
  });

  const all: InternalAlertData[] = [];
  for (const log of logs) {
    if (!log.details) continue;
    try {
      const parsed = JSON.parse(log.details) as InternalAlertData;
      if (viewerKey && Array.isArray(parsed.deletedFor) && parsed.deletedFor.includes(viewerKey)) {
        continue;
      }
      all.push(parsed);
    } catch (e) {}
  }

  if (role === "DIRECTOR") {
    return all.filter(a => a.targetRole === "DIRECTOR" || a.targetRole === "BOTH");
  }
  if (role === "ACCOUNTANT") {
    return all.filter(a => a.targetRole === "ACCOUNTANT" || a.targetRole === "BOTH");
  }
  return all;
}

export async function createAlertInDb(data: {
  tenantId: string;
  creatorId: string;
  creatorName: string;
  targetRole: "DIRECTOR" | "ACCOUNTANT" | "BOTH";
  category: "PAYMENT_DELAY" | "STUDENT_COUNT" | "CASH_DISCREPANCY" | "OTHER";
  title: string;
  description: string;
  priority?: "NORMAL" | "HIGH" | "URGENT";
}): Promise<InternalAlertData> {
  const alertId = `alert-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const alertObj: InternalAlertData = {
    id: alertId,
    tenantId: data.tenantId,
    creatorId: data.creatorId,
    creatorName: data.creatorName,
    targetRole: data.targetRole,
    category: data.category,
    title: data.title,
    description: data.description,
    status: "OPEN",
    priority: data.priority || "NORMAL",
    createdAt: new Date().toISOString()
  };

  const validUser = await prisma.user.findUnique({ where: { id: data.creatorId } });

  await prisma.auditLog.create({
    data: {
      tenantId: data.tenantId,
      userId: validUser ? data.creatorId : null,
      action: "INTERNAL_ALERT_CREATED",
      entityType: "INTERNAL_ALERT",
      entityId: alertId,
      details: JSON.stringify(alertObj)
    }
  });

  return alertObj;
}

export async function resolveAlertInDb(alertId: string, resolvedByName: string): Promise<InternalAlertData | null> {
  const log = await prisma.auditLog.findFirst({
    where: { entityType: "INTERNAL_ALERT", entityId: alertId }
  });
  if (!log || !log.details) return null;

  const parsed = JSON.parse(log.details) as InternalAlertData;
  parsed.status = "RESOLVED";
  parsed.resolvedAt = new Date().toISOString();
  parsed.resolvedByName = resolvedByName;

  await prisma.auditLog.update({
    where: { id: log.id },
    data: { details: JSON.stringify(parsed) }
  });

  return parsed;
}

export async function deleteAlertInDb(alertId: string, tenantId: string, viewerKey?: string): Promise<boolean> {
  if (!viewerKey) {
    const res = await prisma.auditLog.deleteMany({
      where: { tenantId, entityType: "INTERNAL_ALERT", entityId: alertId }
    });
    return res.count > 0;
  }

  const log = await prisma.auditLog.findFirst({
    where: { tenantId, entityType: "INTERNAL_ALERT", entityId: alertId }
  });
  if (!log || !log.details) return false;

  const parsed = JSON.parse(log.details) as InternalAlertData;
  const deletedFor = Array.isArray(parsed.deletedFor) ? [...parsed.deletedFor] : [];
  if (!deletedFor.includes(viewerKey)) {
    deletedFor.push(viewerKey);
  }
  parsed.deletedFor = deletedFor;

  await prisma.auditLog.update({
    where: { id: log.id },
    data: { details: JSON.stringify(parsed) }
  });
  return true;
}
