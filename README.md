# Action List

A private list of next actions and follow-ups shared by the Site owner and Dot. The featured tile shows the highest-urgency open action and lets the guest browse the others. The list remains available for direct access. Guests can enter and edit actions, assign open actions to Dot, follow up, complete, reopen, or delete an action.

## Run locally

Use Node.js 22.13 or later. From The Continental checkout, use the shared packager and run:

```sh
node reference-apps/tools/prepare.mjs --app actions /tmp/continental-preview
cd /tmp/continental-preview/actions
npm start -- --port 4171
```

Open the loopback URL printed by the server. Local preview uses a durable SQLite database and creates synthetic rehearsal records on a fresh database. A hosted Action List starts empty. Confirm storage by adding an action and a follow-up, refreshing the browser, and restarting the preview server with the same database.

## Prepare a private Site

From the prepared directory, `npm run build` emits the Worker and its D1 migration under `dist/`. The approved owner-private Sites workflow supplies the real Site project ID in `.openai/hosting.json`, the `DB` D1 binding, the Site MCP capability, and the `DESK_OWNER_ID` runtime secret. Use the owner's Site-scoped signed-in ID. Keep owner IDs and credentials out of Git and guest instructions.

After an authorised deployment, verify owner access, an unauthorised access rejection, read/write D1 persistence, and authenticated Site MCP read and comment. Test iPhone and Android installation separately. The app supplies a standalone manifest, an Apple touch icon, and standard and maskable install icons. If installation is unavailable, make a labelled link shortcut in the browser the guest uses.

## Hand off to Dot

Give Dot the reviewed private Site reference through its supported Site connection. Ask it to use `desk_list` to inspect the current actions and the workflow from [desk.json](public/desk.json). An item assigned to Dot asks it to review the next step within the owner's approved scope. Permission changes, publishing, contact with another person, and purchases require separate owner approval.

Have Dot post a follow-up through `desk_comment` and verify it appears with Dot attribution beside guest comments. Have it use `desk_edit` with the current action version to record completion only after the requested outcome is met. Use the same operation ID and arguments on retries of a single intended operation. Re-read after a version conflict.

To check actions while the Site is closed, first verify that a supported, owner-approved scheduled task can still access the private Site and write a sample follow-up. Then configure its cadence and time zone with the owner. Suggested task instruction:

> Check the open actions assigned to you in my private Action List. Review the latest notes and handle actions within the scope I approved. Record new progress or a specific blocker. Ask me before taking any action that requires new access or affects another person. Mark an action done only when the requested outcome is complete.

Use the owner's approved time zone when scheduling. The reference app supplies the list and writer. A live schedule requires a linked, authenticated task.
