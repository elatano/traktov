# Connect Traktov to your game

**[Versión en español](CONECTAR.md)** · [Back to the Traktov page](README.md#english)

There is no account to link and no password to type. Traktov knows your progress and your position because it reads two folders the game leaves on your disk:

| Folder | What it is for |
|---|---|
| **Logs** | Marks the quests you accept, complete or fail, and opens the map of your raid |
| **Screenshots** | Shows where you are every time you take a screenshot in raid |

It almost always finds them by itself, even on another drive. If it doesn't, choose them yourself:

![Walkthrough: open Sync, choose the Logs folder, choose the Screenshots folder and see your position on the map](imagenes/connect-folders.webp)

## 1. Check if it is already connected

Open the **Sync** tab and find **Game folders**.

![Game folders: 1, the status; 2, the Logs folder; 3, the screenshots folder](imagenes/game-folders.jpg)

The status (1) should show these two lines:

- **Logs: Reading…**, with more than 0 sessions.
- **Screenshots: Watching…**, with a path that ends in `Screenshots`.

If you see both, go to [step 4](#4-test-it).

## 2. Choose the Logs folder

Press **Browse…** next to *Tarkov Logs folder* (2) and choose the folder named **`Logs`**. It is inside the folder where you installed the game:

| How you installed the game | Where it is |
|---|---|
| Battlestate launcher | `<game folder>\Logs`, next to `EscapeFromTarkov.exe` |
| Steam | `<Steam library>\steamapps\common\Escape from Tarkov\build\Logs` |

**Don't remember where you installed it?**
- On Steam: right-click the game → **Manage** → **Browse local files**. Open `build` and `Logs` is there.
- With the launcher: search for `EscapeFromTarkov.exe` in File Explorer, right-click it → **Open file location**. `Logs` is in that same folder.

Choose `Logs` itself, not the game folder and not one of the `log_…` folders inside it.

## 3. Choose the screenshots folder

Press **Browse…** next to *Screenshots folder* (3) and choose the **`Screenshots`** folder. The game keeps it in your Documents:

`Documents\Escape From Tarkov\Screenshots`

**Did you move your Documents to another drive or to OneDrive?** Press <kbd>Windows</kbd> + <kbd>R</kbd>, type `shell:Personal` and confirm. Your Documents folder opens, wherever it is. Inside, look for `Escape From Tarkov` and then `Screenshots`.

**The folder doesn't exist?** Take a screenshot inside the game and it will be created.

## 4. Test it

1. Get into a raid.
2. Take a screenshot with the in-game key. It is <kbd>Print Screen</kbd> unless you changed it: you can see it in the game settings, under **Controls**, as **Screenshot**.
3. Look at the **Map** tab in Traktov: your position should appear.

Only screenshots taken by the game itself work, because it writes your position in the file name. The ones from Windows (<kbd>Windows</kbd> + <kbd>Shift</kbd> + <kbd>S</kbd>), Steam or your graphics card don't have it.

## 5. Mark the quests you already had

Traktov marks what it finds in the logs saved on your PC. If you reinstalled the game or deleted logs, older quests will be missing. To catch up:

1. In Traktov, open **My PMC** and find **Detect your active quests from a screenshot**.
2. In the game, open **Character → Tasks** and take a screenshot of the list. Here <kbd>Windows</kbd> + <kbd>Shift</kbd> + <kbd>S</kbd> does work.
3. Paste it into Traktov with <kbd>Ctrl</kbd> + <kbd>V</kbd>, check what was detected and press **Apply**. Quests that come before your active ones are marked as completed.

![Detect your active quests from a screenshot](imagenes/detect-quests.jpg)

## If something doesn't work

| What you see | What to do |
|---|---|
| **I couldn't find Tarkov's Logs folder** | Choose it yourself: [step 2](#2-choose-the-logs-folder) |
| **Reading… · 0 sessions, 0 files** | It is the wrong folder. It has to be `Logs`, not the game folder and not a `log_…` one |
| **The folder … Screenshots doesn't exist** | Take a screenshot in the game. If nothing changes, choose it yourself: [step 3](#3-choose-the-screenshots-folder) |
| **Watching…**, but your position doesn't appear | Check that the path ends in `Screenshots`, and that the screenshot is new and was taken in raid with the in-game key |
| You typed the path and it isn't found | Type it without quotes and press **Save** |
| You moved the game and it still reads the old folder | Choose the new `Logs` with **Browse…** |
| You want automatic detection back | Clear the box and press **Save** |
| The quests belong to another mode | At the top right choose **PvP**, **PvP Season** or **PvE**: each one keeps its own progress |

Still not connecting? Write to us with the **Feedback** button in the app and copy the status lines (1). The message is public: if the path shows your Windows user name, remove it first.
