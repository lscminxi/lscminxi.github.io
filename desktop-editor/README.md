# 铭汐 Markdown 编辑器（Windows）

复用网站公开编辑器的 Markdown、公式、图表、LaTeX 搜索和编辑模式，在应用内离线渲染。打开和保存使用系统文件对话框，文件内容原样作为 Markdown 编辑，不改写 front matter。Ctrl+O 打开，Ctrl+S 保存，Ctrl+Shift+S 另存为。未保存更改会在打开另一文件或退出时提醒，另有本机自动草稿。

## 在 Windows 上开发及打包

安装 Node.js 22 LTS、npm 和 Git。仓库根目录运行：

```powershell
cd blog
npm ci
cd ../desktop-editor
npm ci
npm start
```

制作 Windows x64 安装包：

```powershell
npm run dist:win
```

安装程序输出在 `desktop-editor/release/`。首次安装依赖及打包 Electron 需要网络；安装之后应用的编辑和渲染不需要网络。macOS 和 Linux 不在本次目标范围内。

## 外观和壁纸

在「外观与壁纸」展开外观设置，可调整强调色、卡片透明度、毛玻璃和圆角，也可导入 PNG、JPEG、WebP 或 GIF 壁纸（不超过 40 MB）。设置和壁纸只保存于本机，不会上传，壁纸不压缩。纯净模式可用「退出纯净模式」按钮或 Esc 退出。

## 注意

- 应用禁止网络请求，因此 Markdown 中的外链图片不会显示。当前不支持从 Markdown 文件所在目录加载相对图片；数据 URL 图片可以使用。
- 文档以 UTF-8 读取和保存，暂不支持超过 20 MB 的文件；二进制文件不应以 Markdown 打开。
- 编辑器的“标题”“摘要”不参与单独编辑，已有 front matter 保留在正文里。图表预览中修改节点可能会改动正文，和网站编辑器一致。
- 本机自动草稿不等于文件保存：退出或打开其他文件前仍须保存。覆盖已有文件时使用同目录临时文件替换，建议对重要内容保留备份。

仓库的 **Build Windows Markdown editor** GitHub Actions 工作流也会在相关 PR 上构建安装包；运行完成后可在该次运行的 Artifacts 中下载 `minxi-markdown-editor-windows`。安装包目前未进行代码签名，Windows 可能显示未知发布者警告。

合并到 main 后，Windows 工作流构建通过会发布到固定的 `desktop-editor-v1.0.0` Release，并更新百宝箱所链接的安装包；PR 阶段只生成临时构建产物，不发布。

「所见即写」使用 MarkText 的 Muya 编辑内核；点击「预览」可查看博客专用图表和折叠框，再次点击返回。为了避免自动重排或丢失文章内容，包含自定义语法、注释或无法原样往返的 Markdown 时会退回源码编辑；在所见即写界面不兼容原有插入按钮，请先切到「编辑」使用。Muya 上游目前仍处于开发阶段，编辑重要文件前请保留备份。
