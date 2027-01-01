# Mini HR and attendance · scope and decisions

Status: design proposal. The required behaviours below come from the LessTaxi technical brief. The remaining design decisions can change if testing suggests a simpler approach.

## Product outcomes

| ID | Required behaviour | Proof of completion |
| --- | --- | --- |
| AUTH-1 | Admin and employee sign-in, sign-out and role-protected pages | Both roles land on their own start page. A logged-out request fails even after refresh. |
| AUTH-2 | Only admins create employees with temporary passwords | Admin enters details and requests a generated password. No public registration. |
| AUTH-3 | Mandatory password replacement at first login | A restricted user can identify themselves, replace the password or sign out. The API blocks attendance until replacement. |
| PEOPLE-1 | Add, search by name, view, edit and deactivate employees | A profile shows employee ID, full name, email, phone, department and designation. Deactivation preserves history. |
| TIME-1 | Employees can check in and check out more than once per day | Each pair creates an independent work session. A break has no duration in the total. The server records every timestamp. |
| TIME-2 | Prevent invalid attendance actions | A second check-in during an open session and a checkout without a matching open session both fail, including in two tabs. |
| TIME-3 | See today and personal history | An employee can see only their own rows, even when calling the API directly. |
| REPORT-1 | Admin selects one employee and month | Every displayed day shows the sessions and the daily total. The report includes the month total and a useful empty state. |
| UI-1 | Responsive, straightforward interface | Verify keyboard use, narrow layouts, loading, success and actionable errors on every core screen. |
| API-1 | Validate data on the server | Reject malformed input and forbidden actions before writing. Never return internal errors or password hashes. |

## Proposed UX

- Login is shared. No role picker. The API determines access. A signed-in account with a temporary password goes to the change form, even after reloading.
- Admin starts at the directory. Name search is case-insensitive. A profile opens details, edit, a report link and a deactivation confirmation. An inactive profile remains visible and read-only.
- Employees start on Today. A single primary action follows server state. Show the start time for an open session and the sum of closed time separately. The history screen groups by local day and supports month changes.
- Use the same daily rows for the admin report and employee history. The admin chooses a person. The employee view never offers that selector.
- If the connection drops during attendance submission, re-fetch current state before offering another action. A stale page refreshes on a 409. Disable submission while a write is pending.
- Optional dashboard cards, charts, exports, payroll and emailing credentials stay outside the first release. GPS is unnecessary. A working deployment is encouraged.

## Agreed engineering direction

React, Vite and TypeScript with Tailwind CSS, shadcn/ui, TanStack Query, React Hook Form and Zod. Express on Node.js with TypeScript, Mongoose and MongoDB Atlas. REST, bcrypt and JWT. Vitest and Supertest. One Git repository with web/ and api/. Add libraries when the feature uses them.

## Proposed rules to document in the README

1. **Clock.** Store UTC timestamps. Interpret today and month boundaries in Asia/Colombo. Display local dates, times and a zone label. Use an explicit business zone even when the hosting region or browser differs.
2. **Open time.** An open session is visible but contributes no completed time. Keep it available for checkout after midnight, even if today has no new check-in. Never auto-check out at midnight.
3. **Overnight time.** Split completed time at local midnight for display. Retain one underlying session. For month boundaries intersect the interval with the selected month first.
4. **Precision.** Add milliseconds before formatting. Truncate to complete minutes for HH:MM labels. A duration can exceed 24 hours. Display short positive durations below a minute as “<1 min”. Zero remains “0m”.
5. **Deactivation.** Prevent new logins and reject the next protected request, including requests with older cookies. Leave a still-open session as “Unclosed” with no invented end time. Preserve the history and exclude unclosed time. Reinstatement and manual corrections are outside this scope.
6. **First login.** The temporary password stays restricted until a successful change. Show it only when the admin creates the record. Changing the password revokes older sessions and issues a replacement session. A separate seeded demonstration employee can represent someone who has already completed onboarding.
7. **Logout.** Signing out revokes all sessions for that user in this small application. Use an explicit label or message. Signing out must not check the employee out of work.
8. **Employee codes.** Admin enters a unique, immutable employee code. The API uses the stable user document ID for relationships. A change to an email or name does not affect the attendance records.

## Weights from the assignment

Authentication and security 25%, backend and APIs 20%, frontend 20%, database design 15%, code quality and Git 10%, documentation and explanation 10%. These are review weights, not extra features.
