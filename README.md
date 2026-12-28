# Shiny

**Your tank, fresh out of the showroom.**

Shiny gives tanks and guns in Tanki Online a glossy finish: paint that looks lacquered, metal that catches the light, and reflections that slide over the curves as you drive and turn. The map, sky and ground stay exactly as they were.

It works on almost all skins, not just RF.

![Teal tank with Shiny switched on](images/teal.jpg)

![Red tank with Shiny switched on](images/red.jpg)

## How it works

Your graphics card draws every tank using small programs called shaders. Shiny catches the tank shaders as the game loads them and adds some extra lighting maths:

- **Lacquer on paint.** A clear gloss that gets stronger towards the edges of each curve.
- **Real metal behaviour.** Bare steel and gold mirror their surroundings in their own colour.
- **Highlights that follow the sun.** Seams and bolts in the skin bend the light a little.
- **A hidden showroom.** An imaginary room full of light tubes and spot lamps, which your tank reflects.
- **Smoother close-ups.** Stretched skin textures are softened so they don't turn blocky.

It's all done on your own screen. Nobody else sees your shine, and the script sends nothing anywhere. If a game update breaks it, it's built to fall back to the game's normal look.

## Controls

| Keys | What happens |
| --- | --- |
| **Alt + M** | The magic switch. Turns the shine off and on, so you can flip between plain and polished and see the difference. |
| **Alt + L** | Showroom lamps. On: streaks and spots of light sweep across your tank like a car at a motor show. Off: a calmer reflection of just sky and ground. |
| **Alt + ]** | More shine. Each press adds 20%, up to 200% for maximum show-off. |
| **Alt + [** | Less shine. Each press removes 20%, down to a subtle 20%. |

It starts at 100% with the lamps on, and remembers your choice next time. About 15 seconds after loading, a small message tells you it's running.

## Install

### Extension (Chrome, Brave, Edge)

1. Download `Shiny-extension.zip` from [Releases](../../releases) and unzip it.
2. Open `chrome://extensions` (or `brave://extensions`, `edge://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and pick the unzipped folder.
5. Reload the game. Keep the folder, because the browser loads Shiny from it.

### Or as a userscript

Install Violentmonkey, open [Shiny.user.js](Shiny.user.js) and click **Raw**.

Use one or the other, not both.

## Does it affect the game? Can I get banned?

**Gameplay:** no. It changes how tanks look on your screen and nothing else. No aiming help, no automation, no change to speed, damage or protection.

**Ban:** possible, and nobody can promise otherwise. Tanki Online's [game rules](https://tankionline.com/en/rules) restrict third-party software, and the wording is broad enough to cover visual mods. Shiny isn't approved by the game. Use it at your own risk, and don't use it on an account you can't afford to lose.

**FPS:** it's lightweight and ran steadily on the author's PC. Yours may differ; Alt + M lets you compare.

## Licence

Copyright (c) 2026 tanki2. [PolyForm Strict 1.0.0](LICENSE.md): free for personal, non-commercial use. No redistributing, no modified versions.

Unofficial fan project, not affiliated with or endorsed by Tanki Online.
