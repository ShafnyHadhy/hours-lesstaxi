import type { TimeRange } from "./time.js";
import { WorkSession } from "./work-session.js";

export function publicSession(
  session: Pick<
    InstanceType<typeof WorkSession>,
    "_id" | "checkInAt" | "checkOutAt"
  >,
) {
  return {
    sessionId: session._id.toString(),
    checkInAt: session.checkInAt,
    checkOutAt: session.checkOutAt ?? null,
  };
}

export async function readWorkSessions(
  employeeId: string,
  range: TimeRange,
  { openBeforeEnd = false } = {},
) {
  const rows = await WorkSession.find({
    employeeId,
    $or: [
      {
        checkOutAt: null,
        ...(openBeforeEnd && { checkInAt: { $lt: range.end } }),
      },
      { checkInAt: { $lt: range.end }, checkOutAt: { $gt: range.start } },
      { checkInAt: range.start, checkOutAt: range.start },
    ],
  })
    .sort({ checkInAt: 1, _id: 1 })
    .select("checkInAt checkOutAt")
    .lean()
    .exec();
  return rows.map(publicSession);
}
