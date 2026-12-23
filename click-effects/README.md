# 铭汐鼠标点击特效（Windows）

独立的 Windows x64 托盘软件，复用网站的 CialloKing/ba-click-fx 特效：左键点击产生特效，按住左键拖动产生轨迹。透明窗口鼠标穿透，不会有意拦截点击；多显示器分别绘制。默认主题色与网站相同（#4CA7FF），点击时保留外圈圆环、中央闪光、粒子和拖尾，并关闭模糊光晕。已有自定义颜色不会被覆盖，可在颜色设置中点击「恢复默认（网站原色）」使用新默认色。运行后在通知区域右键图标，选择「颜色设置…」可自定义颜色、选择「相对 OKLCH」或「仅调整色相」映射方式，也可恢复默认颜色；设置保存在本机。默认使用相对 OKLCH。托盘菜单还可暂停、恢复、查看说明或退出；双击图标也能暂停/恢复。暂停时全局鼠标钩子会停止。软件默认不会开机自启。

桌面特效按显示器刷新率使用上游原始渲染帧率（实际帧率受性能和系统限制），不会加快动画速度；按住拖动的鼠标采样仍有限制。

程序仅在运行时处理左键和拖动坐标，不读取键盘，也不存储或上传输入数据。动画完全本地运行，不需要联网。Windows 安全桌面、UAC 提示、部分高权限窗口和独占全屏游戏可能无法覆盖；窗口混合机制与网页不同，发光效果可能略有差异。安装包未签名，Windows 可能提示未知发布者。

## Windows 上构建和运行

需要 Windows x64、Node.js 22 和系统自带的 .NET Framework 4.x C# 编译器，仓库根目录执行：

```powershell
cd click-effects
npm ci
npm start
```

打包安装程序：

```powershell
npm run dist:win
```

产物位于 `click-effects/release/Minxi-Click-Effects-Setup.exe`。程序使用 Windows 低级鼠标钩子读取鼠标事件，通过透明、置顶、鼠标穿透窗口渲染。钩子只注册 `WH_MOUSE_LL`，不注册键盘钩子；暂停或退出时关闭助手进程。主进程异常退出时，助手通过关闭的管道退出。

仓库工作流 **Build Windows mouse effects** 在相关 PR 中提供可下载的构建 artifact；合并至 main 后构建成功会更新固定 Release `click-effects-v1.0.0`。特效资源及许可证在打包时从 `blog/themes/minxi/source/vendor/ba-click-fx` 复制。
