# Recipe app

A recipe book, shopping list and pantry for the iPhone home screen. Everything is stored in your own Google Sheet, and the phone keeps a copy so the app works offline.

This repository holds only the app. Your recipes, your sheet's address and your private key are never stored here. The recipes in `test/` are made up.

## Set up your sheet

1. Create a new, empty Google Sheet.
2. Open **Extensions > Apps Script**. Delete what's in the editor, paste all of [`sheet/Code.gs`](sheet/Code.gs), and save.
3. Go back to the sheet and reload the page. After a few seconds a **Recipe app** menu appears.
4. Choose **Recipe app > Set up**. Google asks you to allow the script. Because you're the one who added it, Google warns that it isn't verified: choose **Advanced**, then continue. Run **Set up** again if nothing happened the first time. It creates the tabs and shows your private key.
5. In the Apps Script editor choose **Deploy > New deployment**, pick the type **Web app**, set **Execute as** to **Me** and **Who has access** to **Anyone**, then deploy. Copy the web app address, which ends in `/exec`.

"Anyone" lets the app on your phone reach the script. The script only answers requests that carry your private key, so treat the key like a password. **Recipe app > Make a new private key** replaces it.

## Put the app on your phone

1. Open the app's address in Safari.
2. Tap **Share**, then **Add to Home Screen**, and open the app from there.
3. Paste the web app address and the private key. You only do this once.

## If you change `sheet/Code.gs`

The script in your sheet is a copy, so it doesn't change by itself. To update it:

1. Open your recipe sheet on a computer and choose **Extensions > Apps Script**.
2. Delete what's in the editor, paste all of [`sheet/Code.gs`](sheet/Code.gs), and save.
3. Choose **Deploy > Manage deployments**, then the pencil. Under **Version** pick **New version**, and deploy.

The address and your private key stay the same. Any new tabs are added the next time the app connects.

## Work on the app

There's nothing to build or install. With Node 22 or newer:

- `npm start` runs the app on this computer with a stand-in for the sheet and made-up recipes.
- `npm test` runs the quick tests.
- `npm run flows` goes through every screen and pop-up in WebKit, the browser engine iPhones use, with real presses. It needs Linux with `webkit2gtk-driver` and `xvfb`. Run it before publishing a change.

The font is Figtree, under the SIL Open Font License (`fonts/LICENSE.txt`).
