import mongoose, { Schema, type InferSchemaType } from "mongoose";

export const roles = ["ADMIN", "EMPLOYEE"] as const;
export type Role = (typeof roles)[number];

const requiredForEmployee = function (this: { role: Role }) {
  return this.role === "EMPLOYEE";
};

const userSchema = new Schema(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
    },
    fullName: { type: String, required: true, trim: true },
    role: { type: String, enum: roles, required: true },
    active: { type: Boolean, required: true, default: true },
    passwordHash: { type: String, required: true, select: false },
    mustChangePassword: { type: Boolean, required: true, default: false },
    sessionVersion: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: Number.isSafeInteger,
    },
    employeeCode: {
      type: String,
      required: requiredForEmployee,
      trim: true,
      uppercase: true,
    },
    phone: { type: String, required: requiredForEmployee, trim: true },
    department: { type: String, required: requiredForEmployee, trim: true },
    designation: { type: String, required: requiredForEmployee, trim: true },
  },
  { timestamps: true, bufferCommands: false },
);

userSchema.index(
  { employeeCode: 1 },
  {
    unique: true,
    partialFilterExpression: { role: "EMPLOYEE" },
    name: "unique_employee_code",
  },
);

export const User = mongoose.model("User", userSchema);

type UserFields = InferSchemaType<typeof userSchema>;
export type SessionUser = Pick<
  UserFields,
  | "email"
  | "fullName"
  | "role"
  | "active"
  | "mustChangePassword"
  | "sessionVersion"
> & { id: string };
export type UserWithPassword = SessionUser & { passwordHash: string };

export function publicUser(user: SessionUser) {
  const { id, email, fullName, role, mustChangePassword } = user;
  return { id, email, fullName, role, mustChangePassword };
}

export interface UserStore {
  byEmail(email: string): Promise<UserWithPassword | null>;
  byId(id: string): Promise<SessionUser | null>;
  passwordById(id: string): Promise<UserWithPassword | null>;
  changePassword(
    user: SessionUser,
    passwordHash: string,
  ): Promise<SessionUser | null>;
  revoke(user: SessionUser): Promise<void>;
}

function sessionFilter(user: SessionUser) {
  return { _id: user.id, active: true, sessionVersion: user.sessionVersion };
}

export const userStore: UserStore = {
  async byEmail(email) {
    return User.findOne({ email }).select("+passwordHash").exec();
  },
  async byId(id) {
    return User.findById(id).exec();
  },
  async passwordById(id) {
    return User.findById(id).select("+passwordHash").exec();
  },
  async changePassword(user, passwordHash) {
    return User.findOneAndUpdate(
      sessionFilter(user),
      {
        $set: { passwordHash, mustChangePassword: false },
        $inc: { sessionVersion: 1 },
      },
      { returnDocument: "after" },
    ).exec();
  },
  async revoke(user) {
    await User.updateOne(sessionFilter(user), {
      $inc: { sessionVersion: 1 },
    }).exec();
  },
};
