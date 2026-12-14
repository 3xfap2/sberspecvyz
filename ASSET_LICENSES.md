# Модели и лицензии Игролаба

Получено 12 декабря 2026 года. Все модели поставляются локально в `public/assets/3d/`. Справка для игроков открывается через «Авторы 3D» в подвале сайта. Сервер принимает параметры игрового мира и проверяемые программы игровых правил. Пути к файлам выбирает клиентский каталог `public/models.mjs`.

## Blockly

Визуальный редактор использует [Blockly 13.5.1](https://www.npmjs.com/package/blockly/v/13.5.1). Ядро, перевод, ресурсы и [лицензия Apache 2.0](public/vendor/blockly/LICENSE) поставляются в `public/vendor/blockly/`. Модуль загружается при открытии редактора.

## Лиса

[Fox из Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Fox). Файл `glTF-Binary/Fox.glb` переименован в `fox.glb` без изменения содержимого. Модель PixelMannen © 2014, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Скелет и анимация © 2014 tomkranis. Конвертация © 2017 @AsoboStudio и @scurest. На эти работы распространяется [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). Исходное уведомление в [licenses/Fox.md](licenses/Fox.md).

При воспроизведении применяется масштаб 0,018. Используются Survey в покое, Walk при обычном ходе и Run при быстром беге. Герой имеет прежнюю игровую точку опоры, при ошибке остаётся фигурка из примитивов.

## KayKit Medieval Hexagon Pack 1.0

Kay Lousberg, 2024. [Открытая редакция автора](https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0), [оригинальная лицензия CC0](licenses/KayKit.txt). Исходная папка `addons/kaykit_medieval_hexagon_pack/Assets/gltf/`. Для каждого файла через NodeIO из @gltf-transform/core 4.5.1 выполнены read исходного glTF и write одноимённого GLB со встроенной текстурой. Другие материалы набора в клиентскую сборку не входят.

| Исходный glTF | Файл GLB | Множитель | Применение |
|---|---|---:|---|
| decoration/nature/tree_single_A | tree_single_A | 5 | Ель, резерв из конусов |
| decoration/nature/tree_single_B | tree_single_B | 5 | Дерево, резерв из конусов |
| decoration/nature/trees_A_medium | trees_A_medium | 5 | Опушка, резерв из конусов |
| decoration/nature/mountain_A_grass_trees | mountain_A_grass_trees | 11 | Горы, на островах резервная мельница |
| decoration/nature/rock_single_B | rock_single_B | 8 | Необязательный декор |
| buildings/blue/building_castle_blue | building_castle_blue | 5 | Замок, резервные башни |
| buildings/red/building_windmill_red | building_windmill_red | 6 | Мельница, резервная башня |
| buildings/red/building_home_A_red | building_home_A_red | 6 | Домик, необязательный декор |

Опора построек на плоскости Y=0, габариты проходов и коллизии задаёт код. Статические модели используют экземпляры внутри сцены. Первые девять файлов «Долины» занимают 887 844 байта.

## Полный каталог

До добавления новых героев в поставке был 651 GLB. К лисе и 116 объектам Medieval Hexagon добавлены 534 модели из шести наборов Kay Lousberg с лицензией CC0. Для каждого glTF/GLB сохранена геометрия, встроены ресурсы, добавлен префикс набора. Применён NodeIO из @gltf-transform/core. Имена в каталоге начинаются с первого слова названия набора в нижнем регистре и подчёркивания.

- [City Builder Bits](https://github.com/KayKit-Game-Assets/KayKit-City-Builder-Bits-1.0) · 41 моделей · [лицензия](licenses/KayKit-City-Builder-Bits-1.0.txt)
- [Dungeon Remastered](https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0) · 193 моделей · [лицензия](licenses/KayKit-Dungeon-Remastered-1.0.txt)
- [Furniture Bits](https://github.com/KayKit-Game-Assets/KayKit-Furniture-Bits-1.0) · 53 моделей · [лицензия](licenses/KayKit-Furniture-Bits-1.0.txt)
- [Halloween Bits](https://github.com/KayKit-Game-Assets/KayKit-Halloween-Bits-1.0) · 47 моделей · [лицензия](licenses/KayKit-Halloween-Bits-1.0.txt)
- [Restaurant Bits](https://github.com/KayKit-Game-Assets/KayKit-Restaurant-Bits-1.0) · 143 моделей · [лицензия](licenses/KayKit-Restaurant-Bits-1.0.txt)
- [Space Base Bits](https://github.com/KayKit-Game-Assets/KayKit-Space-Base-Bits-1.0) · 57 моделей · [лицензия](licenses/KayKit-Space-Base-Bits-1.0.txt)

Парсер [Acorn 8.15.0](https://github.com/acornjs/acorn) поставляется как public/vendor/acorn.mjs под [лицензией MIT](licenses/Acorn.txt).

 Имена и габариты декораций приведены в `public/scenery.mjs`. Клиент запрашивает только выбранные для сцены модели. GLB проверены gltf-validator без ошибок и предупреждений, а затем загружены в Babylon.js в Edge.

## Новые игровые персонажи

В поставке 747 GLB (45 098 032 байта). Из 96 новых файлов с префиксом hero_ первые 52 в списке heroModels происходят из [коллекции Quaternius](https://github.com/trebeljahr/quaternius-showcase/blob/main/LICENSES.md), по [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Оригинальные наборы автора приведены ниже.

- [Ultimate Animated Animal Pack](https://quaternius.com/packs/ultimateanimatedanimals.html) — 10, от alpaca до wolf.
- [Animated Dinosaur Pack](https://quaternius.com/packs/animateddinosaurs.html) — 6, от trex до parasaurolophus.
- [Easy Enemy Pack](https://quaternius.com/packs/easyenemy.html) — frog, rat, snake и spider.
- [Animated Fish Pack](https://quaternius.com/packs/animatedfish.html) — dolphin, mantaray и whale.
- [Animated Cute Fish Pack](https://quaternius.com/packs/cutefish.html) — 29, от anglerfish до tuna.

Имена переведены в нижний регистр, у Manta_ray убрано подчёркивание. Нормализованы размеры и высота, удалены неиспользуемые клипы, движения переименованы в Idle, Walk, Run по наличию. У ряда рыб одна анимация плавания, меняется скорость. Файлы от chef до mushroom — 44 оригинальные составные фигурки Игролаба с анимацией узлов, подготовленные для этой сборки. Файлы проверены glTF Validator и загружены в Babylon.js.

## Загрузчик

Из npm-пакета [babylonjs-loaders 9.39.0](https://www.npmjs.com/package/babylonjs-loaders/v/9.39.0) используется `public/vendor/babylon.glTF2FileLoader.min.js`. [Apache 2.0](licenses/Babylon-loaders.md). Версия совпадает с локальным Babylon.js. Инструменты обработки моделей во время игры не требуются.

## Локальная диктовка

[vosk-browser 0.0.8](https://github.com/ccoreilly/vosk-browser) от Ciaran O'Reilly и русская [vosk-model-small-ru-0.22](https://alphacephei.com/vosk/models) от Alpha Cephei распространяются по [Apache 2.0](licenses/Vosk-Apache-2.0.txt). Библиотека скопирована из npm без правок. Модель перепакована из ZIP в tar.gz с каталогом model, веса не изменены.
