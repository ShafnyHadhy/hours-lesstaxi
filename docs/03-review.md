# Review and delivery checklist

These are planned acceptance checks. Mark them complete only after running them on the implemented application. Times below are in Asia/Colombo.

## Design and navigation

Use the design PDF as a reference for spacing, hierarchy and interaction states. “Hours” is a working title. The UI uses dark green (#103F36), mint (#D9F99D), pale grey-green (#F5F7F5), white and near-black. Use a readable sans-serif with clearly aligned time columns. Lucide-style line icons are optional. Status text must work without colour.

| Route | Allowed user | Key interaction |
| --- | --- | --- |
| /login | Signed out | Email, password, show password, sign in, generic error |
| /change-password | First login | Current, new and confirm password, submit or sign out |
| /employees | Admin | Search employees by name, view status, add employee |
| /employees/:id | Admin | Profile, edit details, deactivate, open report |
| /reports | Admin | Select employee and month, see sessions and totals |
| /today | Employee | Current state, single check-in or check-out button, today’s activity |
| /history | Employee | Personal month selector, grouped work sessions and totals |

Choose the route from the current server account, including on hard reload. Edit and creation forms can open as dialogs on desktop and full-height forms on mobile. Return keyboard focus when a dialog closes. Use visible labels, visible focus, descriptive buttons and screen-reader status announcements. At 360px, show each session as stacked text and keep the daily total visible without horizontal page scrolling. Avoid icon-only actions without accessible labels.

## Acceptance checks

| Check | Exercise | Expected result |
| --- | --- | --- |
| A01 | Log in as each role, sign out, retry the previous session. | Correct destination, then 401. Browser back cannot reveal account data. |
| A02 | Create an employee as admin. Call the same API as an employee. | Admin receives a generated password once. Employee receives 403. Profile reads omit passwords and hashes. |
| A03 | Sign in with that password and request /api/me/attendance before changing it. | 403 PASSWORD_CHANGE_REQUIRED. Reload still shows the change form. |
| A04 | Supply the wrong current password, reuse the temporary password, then replace it correctly. | The first two fail. Only the new password works. Old cookies fail. |
| A05 | Request an admin report as an employee, and supply someone else’s ID to a self-service endpoint. | Admin endpoint returns 403. Strict self-service input validation rejects the extra field. No foreign records appear. |
| A06 | Search part of a name, clear search, edit the department and try a duplicate email or code. | Literal name search works. Edit persists. Duplicate returns 409 with useful feedback. |
| A07 | Deactivate an employee in a second browser while signed in. | Next protected request fails, login is refused and completed hours remain on the admin report. Open time stays unclosed. |
| A08 | Send two check-ins concurrently for the same person using a real indexed test collection. | Exactly one 201 and one 409. Another employee can still check in. Client-provided timestamps are rejected. |
| A09 | Send two checkouts for one session, check in again, then retry the old checkout. | Exactly one close succeeds. The new shift remains open. |
| A10 | Start work, log out and log in after local midnight. | The open session is still available for checkout. Only completed time counts. |
| A11 | Compare the daily rows against attendance-cases.json. | Both interfaces agree on lunch breaks, ongoing time, fractions of minutes and month boundaries. |
| A12 | Choose an empty month, an invalid month and an inactive employee. | Empty state and zero, then 400 for invalid input, then preserved history for the inactive profile. |
| A13 | Refresh a protected deep link, interrupt a request and retry using a mobile viewport. | No stale account data, duplicate writes or hidden controls. All pending, retry and empty states are readable. |
| A14 | Use an untrusted origin, omit the required header and try malformed fields. | Reject the requests without state changes or leaked error details. |
| A15 | Clone into an empty directory, install using the lockfile, seed demo data safely, run the instructions, tests and production builds. | A reviewer can reproduce both roles with no undocumented secrets or setup steps. |

## Review rehearsal

1. Use independent browser profiles. Find a profile by name, edit the department and generate a temporary password for a new employee. Do not record the password.
2. As the new employee, show mandatory replacement and continuation with a replacement session. Then check in and check out twice. Explain the database constraint and the ownership filter.
3. Use the existing demo employee for a populated month. Walk through a 7 h 15 min day and a break. Change to an empty month. Explain the reporting policy.
4. Deactivate the new employee. Verify access fails and historical sessions remain. Keep the shared demo employee active.
5. Practise one small change, such as showing the number of completed sessions on each day. Explain how an unfinished session affects this count.

## Submission

- [ ] Keep meaningful Git history. Test repository permissions using an account with reviewer-equivalent access.
- [ ] README gives prerequisites, installation, environment variable names only, test-data setup, run/test/build instructions, time policies, assumptions and limits.
- [ ] Test both sample logins. Use only fictional accounts. Exclude credentials from source, README and screenshots.
- [ ] Check the live URL if deployed. Verify login, reload, cookies, both roles and logout on the hosted version.
- [ ] Capture the actual employee list, personal attendance and monthly report. Never submit the Sprint 00 mockups as application screenshots.
- [ ] Reply in the original email thread with the accessible repository URL, deployed URL if available, clearly labelled admin and employee test credentials, and screenshot attachments.
