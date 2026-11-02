import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReportCardView } from "@/components/ReportCardView";
import type { ReportCardData } from "@/lib/report-card";

const base: ReportCardData = {
  student: { id: "s1", fullName: "Ada Lovelace", admissionNo: "ADM-001" },
  className: "Primary 3",
  term: 1,
  academicYear: "2026/2027",
  schoolName: "Example School",
  schoolMotto: null,
  schoolLogoUrl: null,
  subjects: [],
  overall: { averagePercent: null, letterGrade: null, position: null, classSize: 0 },
  attendance: { present: 0, absent: 0, late: 0, excused: 0, total: 0 },
  behaviour: [],
  remark: null,
};

const render = (data: ReportCardData) =>
  renderToStaticMarkup(createElement(ReportCardView, { data }));

describe("ReportCardView behaviour block", () => {
  it("shows each rated trait with its number and word, and the key", () => {
    const html = render({
      ...base,
      behaviour: [
        { traitId: "t1", name: "Punctuality", rating: 5 },
        { traitId: "t2", name: "Neatness", rating: 3 },
      ],
    });
    expect(html).toContain("Behaviour");
    expect(html).toContain("Punctuality");
    expect(html).toContain("Excellent");
    expect(html).toContain("Neatness");
    expect(html).toContain("Good");
    expect(html).toContain("5 Excellent · 4 Very good · 3 Good · 2 Fair · 1 Poor");
  });

  it("keeps the order it is given", () => {
    const html = render({
      ...base,
      behaviour: [
        { traitId: "t2", name: "Neatness", rating: 3 },
        { traitId: "t1", name: "Punctuality", rating: 5 },
      ],
    });
    expect(html.indexOf("Neatness")).toBeLessThan(html.indexOf("Punctuality"));
  });

  it("leaves the whole block off when nothing has been rated", () => {
    const html = render(base);
    expect(html).not.toContain("Behaviour");
    expect(html).not.toContain("Key:");
  });

  it("escapes a trait name", () => {
    const html = render({ ...base, behaviour: [{ traitId: "t1", name: "<b>Odd</b>", rating: 4 }] });
    expect(html).toContain("&lt;b&gt;Odd&lt;/b&gt;");
    expect(html).not.toContain("<b>Odd</b>");
  });
});
