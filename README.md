# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## Team invoice workspaces

The invoice workspace supports local member attribution for Asma, Bilel, Mrs. Dalel Elleuch, and Mrs. Nourah. Select the current member before uploading. New invoices are assigned to that member and to the selected upload group. Accounting periods default to the invoice month and can be changed when editing a record.

Members can edit, verify, or delete records attributed to the currently selected member. Older records without an uploader remain unassigned until a team member explicitly claims them. Existing group IDs are preserved; records without a group are placed in the default group. Missing dates, invoice numbers, suppliers, totals, duplicates, and unassigned records are summarized in the data-quality panel for review.

**This remains a single-browser, local IndexedDB app.** The member selector and owner checks are organizational UI controls, not authentication or a security boundary; anyone with access to the browser can change the selected member. Data is not shared or synchronized across computers. Backups include the workspace, but restoring replaces only the selected member’s records and preserves other members’ records; older unassigned backup records are skipped. Real account-based permissions or shared workspaces require an authenticated server-backed deployment.

Before deciding the next accounting workflow, review the data-quality panel and arrange a joint review with Mrs. Dalel Elleuch. The app cannot contact her or arrange that meeting.

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
