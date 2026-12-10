# 军棋翻棋

照着「军棋陆战棋」v1.58（com.cnvcs.junqi）那款做的单机翻棋游戏：65 个点经典棋盘（每方 30 个点：23 兵站 + 5 行营 + 2 大本营，中间 3 条前线 + 2 个山界），人机对战，翻棋定色。

## 怎么拿到 APK

推到 GitHub 后，打开仓库的 **Actions** 标签页 → 最新一次运行 → 底部 **Artifacts** 里下载 `junqi-apk`（里面是 `app-debug.apk`），装到手机上就能玩。

也可以在电脑上本地打包（需要 Android SDK + JDK 17）：

```sh
curl -L -o gradle.zip https://services.gradle.org/distributions/gradle-8.7-bin.zip
unzip -q gradle.zip
./gradle-8.7/bin/gradle assembleDebug
# APK 在 app/build/outputs/apk/debug/app-debug.apk
```

## 零权限、64 位

- `AndroidManifest.xml` 里**没有任何 `<uses-permission>`**：不联网、不读存储、不定位、不蓝牙、不读手机状态。游戏是本地 `WebView` 打开 `assets/index.html`，完全离线。
- `app/build.gradle` 里 `abiFilters` 包含 `arm64-v8a`，可以在 64 位手机上安装（那款原版被反馈“不支持 64 位”，这版就是针对这点做的）。

## 玩法（翻棋）

- 50 枚棋子扣在棋盘上（10 个行营不放棋），你先翻任意一张暗牌，翻到什么颜色你就是什么颜色。
- 每回合翻一张暗牌，或走一步自己的明牌。
- 大小：司令 > 军长 > 师长 > 旅长 > 团长 > 营长 > 连长 > 排长 > 工兵；大吃小，同级同归于尽。
- 炸弹遇任何棋子同归于尽，但不能炸军旗；地雷不能动，只有工兵能挖，炸弹炸地雷同归于尽。
- 必须先挖掉对方全部 3 颗地雷，才能扛对方军旗。
- 虚线是铁路：横铁路在第 2、6、7、11 行，竖铁路只在左右两列第 2 行到前线之间成环，最上面一行和最下面一行是公路不是铁路；铁路上的棋子可沿铁路直线滑行，工兵可在铁路交叉点拐弯；行营里的棋子不能被吃；前线只有第 1、3、5 列能过河，第 2、4 列是山界。
- 扛到对方军旗获胜；对方无子可走也判负。
- 难度：简单 / 普通 / 困难，电脑只看明牌，不偷看暗牌。
