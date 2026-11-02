import type { ReportCardData } from "@/lib/report-card";
import { PrintButton } from "@/components/PrintButton";
import { RATING_SCALE, ratingLabel } from "@/lib/behaviour";

export function ReportCardView({
  data,
  editRemarkSlot,
}: {
  data: ReportCardData;
  editRemarkSlot?: React.ReactNode;
}) {
  const attendancePercent =
    data.attendance.total > 0
      ? Math.round((data.attendance.present / data.attendance.total) * 1000) / 10
      : null;

  return (
    <div className="max-w-3xl">
      <div className="mb-4 flex items-center justify-between print:hidden">
        <p className="text-sm text-ink-soft">
          Term {data.term} · {data.academicYear}
        </p>
        <PrintButton />
      </div>

      <div className="rounded-2xl border border-rule bg-white p-4 sm:p-8 print:border-0 print:p-0 print:shadow-none">
        {/* Header */}
        <div className="mb-6 border-b-2 border-ink pb-4 text-center">
          {data.schoolLogoUrl && (
            // Print layouts render outside Next's normal image pipeline,
            // and a plain <img> avoids the Image component's
            // fixed-dimension requirements complicating a document meant
            // to also work as a static print/PDF output.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={data.schoolLogoUrl}
              alt=""
              className="mx-auto mb-2 h-16 w-16 object-contain"
            />
          )}
          <h1 className="font-display text-2xl font-semibold text-ink">{data.schoolName}</h1>
          {data.schoolMotto && (
            <p className="mt-1 text-xs italic text-ink-soft">{data.schoolMotto}</p>
          )}
          <p className="mt-1 text-sm uppercase tracking-wide text-ink-soft">Termly Report Card</p>
        </div>

        {/* Student info */}
        <div className="mb-6 grid grid-cols-1 gap-x-8 gap-y-1 text-sm sm:grid-cols-2 print:grid-cols-2">
          <div>
            <span className="text-ink-soft">Name: </span>
            <span className="font-medium text-ink">{data.student.fullName}</span>
          </div>
          <div>
            <span className="text-ink-soft">Class: </span>
            <span className="font-medium text-ink">{data.className}</span>
          </div>
          <div>
            <span className="text-ink-soft">Admission No: </span>
            <span className="font-medium text-ink">{data.student.admissionNo ?? "—"}</span>
          </div>
          <div>
            <span className="text-ink-soft">Term / Session: </span>
            <span className="font-medium text-ink">
              Term {data.term}, {data.academicYear}
            </span>
          </div>
        </div>

        {/* Subjects table */}
        <div className="mb-6 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b-2 border-ink text-left">
                <th className="py-2 pr-2">Subject</th>
                <th className="py-2 pr-2 text-right">Score (%)</th>
                <th className="py-2 pr-2 text-right">Grade</th>
                <th className="py-2 pr-2 text-right">Position</th>
              </tr>
            </thead>
            <tbody>
              {data.subjects.map((s) => (
                <tr key={s.subjectId} className="border-b border-rule">
                  <td className="py-2 pr-2 text-ink">{s.subjectName}</td>
                  <td className="py-2 pr-2 text-right text-ink">
                    {s.scorePercent !== null ? `${s.scorePercent}%` : "—"}
                  </td>
                  <td className="py-2 pr-2 text-right font-medium text-ink">
                    {s.letterGrade ?? "—"}
                  </td>
                  <td className="py-2 pr-2 text-right text-ink-soft">
                    {s.position ? `${s.position} of ${s.classSize}` : "—"}
                  </td>
                </tr>
              ))}
              {!data.subjects.length && (
                <tr>
                  <td colSpan={4} className="py-4 text-center text-ink-soft">
                    No grades recorded for this term yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Overall + attendance summary */}
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 print:grid-cols-2">
          <div className="rounded-lg border border-rule bg-paper p-4">
            <p className="mb-1 text-xs uppercase tracking-wide text-ink-soft">Overall Average</p>
            <p className="font-display text-xl font-semibold text-ink">
              {data.overall.averagePercent !== null
                ? `${data.overall.averagePercent}% (${data.overall.letterGrade ?? "—"})`
                : "—"}
            </p>
            <p className="text-sm text-ink-soft">
              {data.overall.position
                ? `Position: ${data.overall.position} of ${data.overall.classSize}`
                : "Position: —"}
            </p>
          </div>
          <div className="rounded-lg border border-rule bg-paper p-4">
            <p className="mb-1 text-xs uppercase tracking-wide text-ink-soft">Attendance</p>
            <p className="font-display text-xl font-semibold text-ink">
              {attendancePercent !== null ? `${attendancePercent}%` : "—"}
            </p>
            <p className="text-sm text-ink-soft">
              {data.attendance.present} present · {data.attendance.absent} absent ·{" "}
              {data.attendance.late} late · {data.attendance.excused} excused
            </p>
          </div>
        </div>

        {/* Behaviour: the class teacher's ratings, 1 to 5 */}
        {data.behaviour.length > 0 && (
          <div className="mb-6 border-t border-rule pt-4">
            <p className="mb-2 text-xs uppercase tracking-wide text-ink-soft">Behaviour</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <tbody>
                  {data.behaviour.map((b) => (
                    <tr key={b.traitId} className="border-b border-rule last:border-0">
                      <td className="py-1.5 pr-4 text-ink">{b.name}</td>
                      <td className="w-12 py-1.5 text-center font-semibold text-ink">{b.rating}</td>
                      <td className="py-1.5 pl-4 text-ink-soft">{ratingLabel(b.rating)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-ink-soft">
              Key: {RATING_SCALE.map((r) => `${r.value} ${r.label}`).join(" · ")}
            </p>
          </div>
        )}

        {/* Remarks */}
        <div className="space-y-3 border-t border-rule pt-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-ink-soft">
              Class Teacher&apos;s Remark
            </p>
            <p className="text-sm text-ink">
              {data.remark?.classTeacherRemark || "No remark yet."}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-ink-soft">
              Head Teacher&apos;s / Admin Remark
            </p>
            <p className="text-sm text-ink">{data.remark?.adminRemark || "No remark yet."}</p>
          </div>
        </div>

        {/* Signatures and stamp — shown on-screen for a preview and
            printed as part of the physical document. */}
        <div className="mt-10 grid grid-cols-3 gap-6 pt-4">
          <div className="text-center">
            <div className="h-12 border-b border-ink" />
            <p className="mt-1 text-xs text-ink-soft">Class Teacher&apos;s Signature</p>
          </div>
          <div className="text-center">
            <div className="h-12 border-b border-ink" />
            <p className="mt-1 text-xs text-ink-soft">Head Teacher&apos;s Signature</p>
          </div>
          <div className="text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-ink-soft text-[9px] uppercase leading-tight text-ink-soft">
              Official
              <br />
              Stamp
            </div>
          </div>
        </div>
      </div>

      {editRemarkSlot && <div className="print:hidden">{editRemarkSlot}</div>}
    </div>
  );
}
