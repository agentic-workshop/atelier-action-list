# Action List

A private list of next actions and follow-ups shared by the Site owner and Dot. The featured tile shows the highest-urgency open action and lets the guest browse the others. The list remains available for direct access. Guests can enter and edit actions, assign open actions to Dot, follow up, complete, reopen, or delete an action.

## Commissioned use

Guests and their Dots may use and adapt this reference to build their own private ChatGPT Site. This statement does not grant an additional open-source license.

## Fit the mobile surface

Every themed build must use the chosen surface's original bundled Atelier WebP as the working mobile background. The primary swatch supplies the image by default. Use `--surface` for a surface override. Palette and surface can differ. This example keeps palette 02 and uses the original artwork from surface 03.

```sh
npm run fit -- --base 27 --palette 02 --surface 03
npm start
```

On a phone-width screen with synthetic content, confirm the actual artwork stays visible below the toolbar as you scroll. Scroll through the action list and open an action. Check that titles, urgency markers and action controls stay readable. Keep the reviewed focal crop and readability scrim. Check the fitted palette when the image fails and system colours in forced-colors mode. [Shared fit and hosting instructions](HOSTING.md#use-this-starter-for-an-atelier-fitting)

## Run locally

Clone the independent starter repository at a reviewed revision and use Node.js 22.13 or later. From the clone root:

```sh
npm start -- --port 4171
```

The preview runs on loopback, uses synthetic fixtures, and stores local data in `.data/desk.sqlite`. Open the printed URL, add a sample item, refresh, then restart the server and confirm the item persists. In another terminal, run `npm run build`. The build creates a Worker and D1 migration in `dist/`; it does not deploy or establish authentication. No external packages are required.


For owner-private deployment, review [HOSTING.md](HOSTING.md) in the standalone package and verify authentication, persistence, Dot access and phone installation on the actual service and devices. Public source does not make an owner's Site or data public. Continue development in Codex Cloud by connecting the independent repository and using the same clone-root commands; review changes and deployment permissions before release.

## Prepare a private Site

From the prepared directory, `npm run build` emits the Worker and its D1 migration under `dist/`. A supported owner-private Sites workflow needs the real Site project ID in `.openai/hosting.json`, the `DB` D1 binding, the Site MCP capability, and an owner identity configured as described in HOSTING.md. Verify that the service supports these settings and enforces owner access. Keep owner IDs and credentials out of Git and guest instructions.

After an authorised deployment, verify owner access, an unauthorised access rejection, read/write D1 persistence, and authenticated Site MCP read and comment. Test iPhone and Android installation separately. The app supplies a standalone manifest, an Apple touch icon, and standard and maskable install icons. If installation is unavailable, make a labelled link shortcut in the browser the guest uses.

## Hand off to Dot

Give Dot the reviewed private Site reference through its supported Site connection. Ask it to use `desk_list` to inspect the current actions and the workflow from [desk.json](public/desk.json). An item assigned to Dot asks it to review the next step within the owner's approved scope. Permission changes, publishing, contact with another person, and purchases require separate owner approval.

Have Dot post a follow-up through `desk_comment` and verify it appears with Dot attribution beside guest comments. Have it use `desk_edit` with the current action version to record completion only after the requested outcome is met. Use the same operation ID and arguments on retries of a single intended operation. Re-read after a version conflict.

To check actions while the Site is closed, first verify that a supported, owner-approved scheduled task can still access the private Site and write a sample follow-up. Then configure its cadence and time zone with the owner. Suggested task instruction:

> Check the open actions assigned to you in my private Action List. Review the latest notes and handle actions within the scope I approved. Record new progress or a specific blocker. Ask me before taking any action that requires new access or affects another person. Mark an action done only when the requested outcome is complete.

Use the owner's approved time zone when scheduling. The reference app supplies the list and writer. A live schedule requires a linked, authenticated task.
