import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/features/auth/api";
import {
  employeeProfile,
  useEmployeeWrites,
  type CreatedEmployee,
  type Employee,
} from "./api";

const requiredText = (max: number) =>
  z.string().trim().min(1, "This field is required.").max(max);
const details = {
  fullName: requiredText(120),
  email: z.string().trim().pipe(z.email("Enter a valid email.").max(254)),
  phone: requiredText(40),
  department: requiredText(100),
  designation: requiredText(100),
};
const createSchema = z.object({
  employeeCode: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, "This field is required.")
    .max(40),
  ...details,
});
const editSchema = z.object({ employeeCode: z.string(), ...details });
type Fields = z.infer<typeof createSchema>;

const fieldLabels = {
  employeeCode: "Employee code",
  fullName: "Full name",
  email: "Work email",
  phone: "Phone",
  department: "Department",
  designation: "Designation",
} satisfies Record<keyof Fields, string>;

function EmployeeForm({
  employee,
  submitError,
  pending,
  onSave,
}: {
  employee?: Employee;
  submitError?: string;
  pending: boolean;
  onSave: (
    fields: Fields,
    dirtyFields: Partial<Record<keyof Fields, boolean>>,
  ) => void;
}) {
  const prefix = useId();
  const {
    register,
    handleSubmit,
    formState: { errors, dirtyFields, isDirty },
  } = useForm<Fields>({
    defaultValues: employee && {
      employeeCode: employee.employeeCode,
      fullName: employee.fullName,
      email: employee.email,
      phone: employee.phone,
      department: employee.department,
      designation: employee.designation,
    },
    resolver: zodResolver(employee ? editSchema : createSchema),
  });

  return (
    <form
      className="employee-form"
      noValidate
      onSubmit={handleSubmit((fields) => onSave(fields, dirtyFields))}
    >
      {(Object.keys(fieldLabels) as (keyof Fields)[]).map((name) => {
        const id = `${prefix}-${name}`;
        return (
          <div className="auth-field" key={name}>
            <label htmlFor={id}>{fieldLabels[name]}</label>
            <input
              {...register(name)}
              id={id}
              type={
                name === "email" ? "email" : name === "phone" ? "tel" : "text"
              }
              readOnly={Boolean(employee) && name === "employeeCode"}
              aria-invalid={Boolean(errors[name])}
              aria-describedby={errors[name] ? `${id}-error` : undefined}
            />
            {errors[name] && (
              <p id={`${id}-error`} className="auth-error">
                {errors[name].message}
              </p>
            )}
          </div>
        );
      })}
      {submitError && (
        <p className="auth-error" role="alert">
          {submitError}
        </p>
      )}
      <div className="employee-actions">
        <Button
          type="submit"
          disabled={pending || (Boolean(employee) && !isDirty)}
        >
          {pending ? "Saving…" : employee ? "Save changes" : "Create employee"}
        </Button>
        <Link to={employee ? `/employees/${employee.id}` : "/employees"}>
          Cancel
        </Link>
      </div>
    </form>
  );
}

function EmployeeDialog({
  title,
  children,
  onDismiss,
  busy = false,
}: {
  title: string;
  children: (close: () => void) => ReactNode;
  onDismiss: () => void;
  busy?: boolean;
}) {
  const label = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={label}
      className="employee-dialog"
      onClose={onDismiss}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
    >
      <h2 id={label}>{title}</h2>
      {children(() => dialog.current?.close())}
    </dialog>
  );
}

function CredentialsDialog({
  credentials,
  onDismiss,
}: {
  credentials: CreatedEmployee;
  onDismiss: () => void;
}) {
  const [copyStatus, setCopyStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(credentials.temporaryPassword);
      setCopyStatus("Temporary password copied.");
    } catch {
      setCopyStatus(
        "Clipboard unavailable. Select and copy the password manually.",
      );
    }
  }

  return (
    <EmployeeDialog title="Employee created" onDismiss={onDismiss}>
      {(close) => (
        <>
          <p>
            This temporary password is displayed once. Share it privately with
            the employee.
          </p>
          <dl className="employee-details">
            <div>
              <dt>Work email</dt>
              <dd>{credentials.employee.email}</dd>
            </div>
            <div>
              <dt>Temporary password</dt>
              <dd>
                <code>{credentials.temporaryPassword}</code>
              </dd>
            </div>
          </dl>
          <div className="employee-actions">
            <Button
              type="button"
              variant="secondary"
              onClick={() => void copy()}
            >
              Copy password
            </Button>
            <Button type="button" onClick={close}>
              Done
            </Button>
          </div>
          <p role="status">{copyStatus}</p>
        </>
      )}
    </EmployeeDialog>
  );
}

export function EmployeeCreate() {
  const navigate = useNavigate();
  const { refresh, handleError } = useEmployeeWrites();
  const [credentials, setCredentials] = useState<CreatedEmployee | null>(null);
  const create = useMutation({
    networkMode: "always",
    mutationFn: async (fields: Fields) => {
      const result = await apiRequest<CreatedEmployee>("employees", {
        method: "POST",
        body: fields,
      });
      // Keep the password in the one-time dialog state, outside the mutation and query caches.
      setCredentials(result);
    },
    onSuccess: () => {
      void refresh();
    },
    onError: handleError,
  });

  return (
    <section>
      <Link to="/employees">All employees</Link>
      <h1>Add employee</h1>
      <EmployeeForm
        pending={create.isPending}
        submitError={create.error?.message}
        onSave={(fields) => {
          if (!create.isPending && !credentials) create.mutate(fields);
        }}
      />
      {credentials && (
        <CredentialsDialog
          credentials={credentials}
          onDismiss={() => {
            const id = credentials.employee.id;
            setCredentials(null);
            void navigate(`/employees/${id}`);
          }}
        />
      )}
    </section>
  );
}

function useProfile() {
  const { id = "" } = useParams<"id">();
  return useQuery(employeeProfile(id));
}

function ProfileStatus({ error, retry }: { error?: Error; retry: () => void }) {
  return (
    <section>
      <Link to="/employees">All employees</Link>
      {error ? (
        <>
          <p role="alert" className="auth-error">
            {error.message}
          </p>
          <Button type="button" variant="secondary" onClick={retry}>
            Retry
          </Button>
        </>
      ) : (
        <p role="status">Loading employee…</p>
      )}
    </section>
  );
}

export function EmployeeProfile() {
  const profile = useProfile();
  const { state } = useLocation();
  const { refresh, handleError } = useEmployeeWrites();
  const [confirm, setConfirm] = useState(false);
  const [deactivated, setDeactivated] = useState(false);
  const deactivate = useMutation({
    networkMode: "always",
    mutationFn: (id: string) =>
      apiRequest<void>(`employees/${id}/deactivate`, {
        method: "POST",
        body: {},
      }),
    onSuccess: async () => {
      await refresh();
      setConfirm(false);
      setDeactivated(true);
    },
    onError: handleError,
  });

  if (!profile.isSuccess)
    return (
      <ProfileStatus
        error={profile.error ?? undefined}
        retry={() => void profile.refetch()}
      />
    );
  const employee = profile.data;

  return (
    <section>
      <Link to="/employees">All employees</Link>
      <div className="directory-title">
        <h1>{employee.fullName}</h1>
        <span className="employee-status" data-active={employee.active}>
          {employee.active ? "Active" : "Inactive"}
        </span>
      </div>
      {deactivated && <p role="status">Employee deactivated.</p>}
      {state?.updated === employee.id && !deactivated && (
        <p role="status">Employee details updated.</p>
      )}
      <dl className="employee-details">
        {(Object.keys(fieldLabels) as (keyof Fields)[]).map((name) => (
          <div key={name}>
            <dt>{fieldLabels[name]}</dt>
            <dd>{employee[name]}</dd>
          </div>
        ))}
      </dl>
      <div className="employee-actions">
        <Link to={`/reports?employeeId=${employee.id}`}>
          View attendance report
        </Link>
        {employee.active && (
          <>
            <Link className="directory-action" to="edit">
              Edit employee
            </Link>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                deactivate.reset();
                setConfirm(true);
              }}
            >
              Deactivate employee
            </Button>
          </>
        )}
      </div>
      {confirm && (
        <EmployeeDialog
          title="Deactivate employee?"
          busy={deactivate.isPending}
          onDismiss={() => setConfirm(false)}
        >
          {(close) => (
            <>
              <p>
                {employee.fullName} will lose account access. Their record will
                be kept.
              </p>
              {deactivate.error && (
                <p role="alert" className="auth-error">
                  {deactivate.error.message}
                </p>
              )}
              <div className="employee-actions">
                <Button
                  type="button"
                  variant="outline"
                  disabled={deactivate.isPending}
                  onClick={close}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={deactivate.isPending}
                  onClick={() => deactivate.mutate(employee.id)}
                >
                  {deactivate.isPending
                    ? "Deactivating…"
                    : "Deactivate employee"}
                </Button>
              </div>
            </>
          )}
        </EmployeeDialog>
      )}
    </section>
  );
}

export function EmployeeEdit() {
  const profile = useProfile();
  const navigate = useNavigate();
  const { refresh, handleError } = useEmployeeWrites();
  const update = useMutation({
    networkMode: "always",
    mutationFn: ({
      id,
      fields,
    }: {
      id: string;
      fields: Record<string, string>;
    }) =>
      apiRequest<Employee>(`employees/${id}`, {
        method: "PATCH",
        body: fields,
      }),
    onSuccess: async (employee) => {
      await refresh();
      void navigate(`/employees/${employee.id}`, {
        state: { updated: employee.id },
      });
    },
    onError: handleError,
  });

  if (!profile.isSuccess)
    return (
      <ProfileStatus
        error={profile.error ?? undefined}
        retry={() => void profile.refetch()}
      />
    );
  const employee = profile.data;
  if (!employee.active)
    return (
      <section>
        <Link to={`/employees/${employee.id}`}>Back to profile</Link>
        <p role="status">Inactive employee profiles are read-only.</p>
      </section>
    );

  return (
    <section>
      <Link to={`/employees/${employee.id}`}>Back to profile</Link>
      <h1>Edit employee</h1>
      <EmployeeForm
        key={employee.id}
        employee={employee}
        submitError={update.error?.message}
        pending={update.isPending}
        onSave={({ employeeCode: _employeeCode, ...fields }, dirty) => {
          const changes = Object.fromEntries(
            Object.entries(fields).filter(
              ([key]) => dirty[key as keyof Fields],
            ),
          );
          if (!update.isPending && Object.keys(changes).length) {
            update.mutate({ id: employee.id, fields: changes });
          }
        }}
      />
    </section>
  );
}
