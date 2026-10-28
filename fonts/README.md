# Bundled fonts

All fonts here are licensed under the SIL Open Font License 1.1 (see `OFL.txt`).

| Family | Face(s) | Used for |
|---|---|---|
| Stardos Stencil | Bold, Regular | headlines, numerals |
| Bowlby One | Regular | bundled but not referenced by any theme |
| Barlow Condensed | Regular, SemiBold, Bold | eyebrows, chrome, legends |
| Inter | Regular, SemiBold | body |

## Install (Windows, per-user, no admin)

```powershell
.\install-fonts.ps1
```

Install only selected families (case-insensitive, spaces optional):

```powershell
.\install-fonts.ps1 -Families "Stardos Stencil","Inter"
```

The installer copies each `.ttf` into `%LOCALAPPDATA%\Microsoft\Windows\Fonts`,
registers it under `HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Fonts`,
and notifies Windows that the font list changed. It is safe to run repeatedly.

## Manual install

Right-click each `.ttf` → **Install for me only**.

## Note for shared decks

Fonts are **not embedded** in generated `.pptx` files. A deck opened on a
machine without these fonts will substitute them. Run the installer on every
machine that will present or edit the deck.
