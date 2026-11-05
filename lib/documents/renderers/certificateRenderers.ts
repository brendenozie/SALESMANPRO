/**
 * Student & Institutional Certificate PDF Renderers
 * 1. Royal Gold Crest Certificate (certificate-classic)
 * 2. Modern Honours Certificate (certificate-modern)
 */

import { jsPDF } from "jspdf";
import { CertificateDocumentData } from "../types";
import {
  drawQrCode,
  generateQrCodeDataUrl,
  hexToRgb,
  resolveImageBase64,
} from "../pdfUtils";

export async function renderCertificateClassic(data: CertificateDocumentData): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: "landscape", format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const primaryColor = hexToRgb(data.school.primaryColor || "#1E3A8A");
  const goldColor: [number, number, number] = [197, 160, 89];

  // Warm parchment-tinted background
  doc.setFillColor(255, 253, 247);
  doc.rect(0, 0, pageWidth, pageHeight, "F");

  // Double Ceremonial Border
  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(1.5);
  doc.rect(10, 10, pageWidth - 20, pageHeight - 20);

  doc.setDrawColor(...goldColor);
  doc.setLineWidth(0.7);
  doc.rect(13, 13, pageWidth - 26, pageHeight - 26);

  // Corner Ornaments
  doc.setFillColor(...goldColor);
  doc.circle(13, 13, 2, "F");
  doc.circle(pageWidth - 13, 13, 2, "F");
  doc.circle(13, pageHeight - 13, 2, "F");
  doc.circle(pageWidth - 13, pageHeight - 13, 2, "F");

  // School Crest / Logo
  const logoData = await resolveImageBase64(data.school.logoUrl);
  if (logoData) {
    try {
      doc.addImage(logoData.dataUrl, logoData.format, pageWidth / 2 - 11, 18, 22, 22);
    } catch {
      doc.setFillColor(...primaryColor);
      doc.circle(pageWidth / 2, 29, 10, "F");
    }
  } else {
    doc.setFillColor(...primaryColor);
    doc.circle(pageWidth / 2, 29, 10, "F");
    doc.setFont("times", "bold");
    doc.setFontSize(12);
    doc.setTextColor(255, 255, 255);
    doc.text(data.school.name.slice(0, 2).toUpperCase(), pageWidth / 2, 31, { align: "center" });
  }

  // Institution Name & Motto
  doc.setFont("times", "bold");
  doc.setFontSize(20);
  doc.setTextColor(...primaryColor);
  doc.text(data.school.name.toUpperCase(), pageWidth / 2, 48, { align: "center" });

  if (data.school.motto) {
    doc.setFont("times", "italic");
    doc.setFontSize(10);
    doc.setTextColor(...goldColor);
    doc.text(`"${data.school.motto}"`, pageWidth / 2, 54, { align: "center" });
  }

  // Award Title Banner
  doc.setFillColor(...primaryColor);
  doc.roundedRect(pageWidth / 2 - 85, 60, 170, 12, 2, 2, "F");
  doc.setFont("times", "bold");
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  doc.text((data.awardTitle || "CERTIFICATE OF EXCELLENCE").toUpperCase(), pageWidth / 2, 68, {
    align: "center",
  });

  // Presentation Prelude
  doc.setFont("times", "italic");
  doc.setFontSize(12);
  doc.setTextColor(71, 85, 105);
  doc.text("This official certificate is proudly presented to", pageWidth / 2, 84, {
    align: "center",
  });

  // Recipient Name
  doc.setFont("times", "bolditalic");
  doc.setFontSize(26);
  doc.setTextColor(15, 23, 42);
  doc.text(data.recipient.name, pageWidth / 2, 98, { align: "center" });

  // Gold underline beneath recipient name
  doc.setDrawColor(...goldColor);
  doc.setLineWidth(0.8);
  doc.line(pageWidth / 2 - 70, 102, pageWidth / 2 + 70, 102);

  // Recipient Metadata (Admission / Class / Academic Year)
  const metaParts = [
    data.recipient.admissionNumber ? `Admission No: ${data.recipient.admissionNumber}` : "",
    data.recipient.className ? `Class: ${data.recipient.className}` : "",
    data.recipient.academicYear ? `Session: ${data.recipient.academicYear}` : "",
  ].filter(Boolean);
  if (metaParts.length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...primaryColor);
    doc.text(metaParts.join("   •   "), pageWidth / 2, 109, { align: "center" });
  }

  // Citation Paragraph
  doc.setFont("times", "normal");
  doc.setFontSize(12.5);
  doc.setTextColor(51, 65, 85);
  const splitCitation = doc.splitTextToSize(data.achievementCitation, pageWidth - 80);
  doc.text(splitCitation, pageWidth / 2, 121, { align: "center" });

  // Signatories & Verification QR
  const sigY = pageHeight - 36;
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.4);
  doc.line(35, sigY, 105, sigY);
  doc.line(pageWidth - 105, sigY, pageWidth - 35, sigY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(data.signatoryLeft?.name || "Class Facilitator", 70, sigY + 5, { align: "center" });
  doc.text(data.signatoryRight?.name || data.school.principalName || "Principal", pageWidth - 70, sigY + 5, {
    align: "center",
  });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(data.signatoryLeft?.title || "Class Teacher", 70, sigY + 10, { align: "center" });
  doc.text(data.signatoryRight?.title || "Head of Institution", pageWidth - 70, sigY + 10, { align: "center" });

  // QR Verification in center bottom
  const qrUrl = data.verificationUrl || `https://salesmanpro.com/verify/certificate/${data.certificateNumber}`;
  const qrDataUrl = await generateQrCodeDataUrl(qrUrl);
  if (qrDataUrl) {
    drawQrCode(doc, qrDataUrl, pageWidth / 2 - 11, sigY - 16, 22);
  }

  doc.setFont("courier", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Certificate No: ${data.certificateNumber}   |   Issued: ${data.issueDate}`, pageWidth / 2, pageHeight - 16, {
    align: "center",
  });

  return doc;
}

export async function renderCertificateModern(data: CertificateDocumentData): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: "landscape", format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const tealColor: [number, number, number] = [15, 118, 110];

  // Left vertical accent bar
  doc.setFillColor(...tealColor);
  doc.rect(0, 0, 16, pageHeight, "F");

  // Outer sleek border
  doc.setDrawColor(...tealColor);
  doc.setLineWidth(0.8);
  doc.rect(22, 12, pageWidth - 34, pageHeight - 24);

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text(data.school.name.toUpperCase(), 32, 28);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.setTextColor(...tealColor);
  doc.text((data.awardTitle || "CERTIFICATE OF HONOURS").toUpperCase(), 32, 45);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(100, 116, 139);
  doc.text("AWARDED TO", 32, 62);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(26);
  doc.setTextColor(15, 23, 42);
  doc.text(data.recipient.name, 32, 76);

  const metaParts = [
    data.recipient.admissionNumber ? `ID: ${data.recipient.admissionNumber}` : "",
    data.recipient.className ? `Class: ${data.recipient.className}` : "",
    data.category ? `Category: ${data.category}` : "",
  ].filter(Boolean);
  if (metaParts.length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...tealColor);
    doc.text(metaParts.join("  •  "), 32, 85);
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  doc.setTextColor(51, 65, 85);
  const splitCitation = doc.splitTextToSize(data.achievementCitation, pageWidth - 75);
  doc.text(splitCitation, 32, 98);

  const sigY = pageHeight - 32;
  doc.setDrawColor(203, 213, 225);
  doc.line(32, sigY, 100, sigY);
  doc.line(120, sigY, 190, sigY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(data.signatoryLeft?.name || "Class Facilitator", 32, sigY + 5);
  doc.text(data.signatoryRight?.name || data.school.principalName || "Principal", 120, sigY + 5);

  const qrUrl = data.verificationUrl || `https://salesmanpro.com/verify/certificate/${data.certificateNumber}`;
  const qrDataUrl = await generateQrCodeDataUrl(qrUrl);
  if (qrDataUrl) {
    drawQrCode(doc, qrDataUrl, pageWidth - 52, sigY - 18, 26);
  }

  doc.setFont("courier", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Ref: ${data.certificateNumber} • Date: ${data.issueDate}`, 32, pageHeight - 16);

  return doc;
}

