import mongoose, { Schema } from "mongoose";

const workSessionSchema = new Schema(
  {
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    checkInAt: { type: Date, required: true, immutable: true },
    checkOutAt: { type: Date, default: null },
  },
  { collection: "workSessions", timestamps: true, bufferCommands: false },
);

workSessionSchema.index({ employeeId: 1, checkInAt: 1 });
workSessionSchema.index(
  { employeeId: 1 },
  {
    unique: true,
    partialFilterExpression: { checkOutAt: null },
    name: "one_open_per_employee",
  },
);

export const WorkSession = mongoose.model("WorkSession", workSessionSchema);
