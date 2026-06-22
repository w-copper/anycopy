# AnyCopy Edit/Copy Switch

A Tampermonkey userscript that adds a small floating button on the right side of every page.

## Features

- `Copy mode`: restores text selection, right-click menu, and common copy shortcuts on pages that block copying.
- `Edit mode`: tries to unlock disabled or readonly controls and enables page editing.
- `Off`: disables the helper mode for the current page session.

## Install

1. Install Tampermonkey in your browser.
2. Open the raw userscript URL:
   <https://raw.githubusercontent.com/w-copper/anycopy/main/anycopy.user.js>
3. Tampermonkey should detect the script and show an install page.
4. Click `Install`, then refresh the target page.

If the install page does not open automatically, create a new Tampermonkey script manually and paste the content of `anycopy.user.js`.

## Usage

After the page loads, click the floating button on the right side of the page and choose:

- `Copy mode` when you want to select or copy page content.
- `Edit mode` when you want to interact with disabled controls or temporarily edit page text.
- `Off` to return to normal page behavior.

## Notes

Some websites use iframe isolation, shadow DOM, or server-side restrictions. This script handles common client-side restrictions, but it cannot bypass all technical or permission barriers.
