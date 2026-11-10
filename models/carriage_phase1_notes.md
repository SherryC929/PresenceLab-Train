# Phase 1 审阅说明

模型由 `scripts/build_carriage_phase1.py` 生成。参考图只用于观察，未作为纹理、背景平面或模型元素导入。没有修改 Three.js 原型。

## 尺寸和组织

- Blender 坐标：X 为车长，Y 为车宽，Z 向上；地板表面 Z=0。
- 净空：X=-5.60…5.60，Y=-1.40…1.40，顶棚内表面最高 Z=2.70。
- 中部 9.60 m，两端各 0.80 m；六个 1.60 m 模块，每侧相同。
- 墙厚 0.10 m，位于净空外侧；顶棚实体厚度 0.075 m，向上增加。
- 顶棚肋向内突出 0.045 m；标称最高净高在肋间测量。
- 家具区每侧 0.90 m，中央保留 1.00 m 通道。实际坐垫宽 0.82 m、深 0.40 m，顶面高 0.45 m。
- 桌面沿 X 为 0.50 m，沿 Y 为 0.70 m，顶面高 0.75 m。由于模块紧凑，桌面在高度方向错开坐垫并略覆盖其前缘。
- 每组 `Booth_*` 父对象管理两个 `Seat_*` 父对象和一个 `Table_*` 对象，软包、支撑、桌脚等分别可编辑。
- `Architecture`、`Windows`、`Furniture`、`Fixtures` 管理资产；`Materials` 为预留集合，材质实际位于 Blender 材质数据块；`Presentation` 只包含预览相机及补光，不导出。

## 窗户及导出

`Window_Left_01`…`Window_Left_06`、`Window_Right_01`…`Window_Right_06` 是独立窗框网格，也是未来的交互标识节点。它们具有 `interaction_type`、`portal_id`、`opening_center`、`opening_width_m` 和 `opening_height_m` 自定义属性，导出到 GLB extras。

窗洞为真实圆角镂空，没有玻璃或封窗平面。未来点击窗框可直接射线检测；点击洞口内部需要之后添加独立 portal 交互面，本阶段尚未添加。`opening_center` 的数组记录 Blender 坐标，不会被 glTF 导出器自动转换为 Y-up。

GLB 使用标准 Y-up 导出，保留名称、父子关系及灯光。Blender 中的倒角修改器在源文件中保留，导出时求值。脚本检查 GLB 节点名称，并通过 Blender glTF 导入器执行实际回读；没有在浏览器/Three.js 原型中测试。

## 预览和外观限制

- `carriage_perspective_preview.png`：完整场景中央通道视角。
- `carriage_side_preview.png`：临时隐藏近侧家具、近侧墙窗和顶棚，展示远侧六组卡座。
- `carriage_top_preview.png`：临时隐藏顶棚和行李架，展示全车布局。
- 保存的 `.blend` 和 GLB 都是完整场景，不保存预览剖切隐藏状态。
- 窗外灰色为 World 环境色，不是封窗几何；没有室外场景或植物。
- 保留胡桃木、酒红软包、黄铜及暖光的主要配色。软包褶皱、雕花、磨损、装饰画和复杂金属网没有细化，造型和材质比参考图简洁。
- 程序化细微凹凸只在 Blender 中显示；GLB 保留基础 PBR 色彩、粗糙度、金属度和自发光，没有烘焙材质贴图。
- 为保持可编辑性，细节对象数量较多；浏览器性能、实例化和纹理优化留待后续审阅后处理，当前并未宣称完成网站性能验收。
- 门为关闭状态，可编辑且原点位于侧铰链；尚未设置开门动画或碰撞系统。

## 再生成与检查

在项目根目录执行下列 PowerShell 命令，会重新生成同名 Phase 1 文件和预览：

```powershell
& 'C:\Program Files\Blender Foundation\Blender 4.5\blender.exe' --background --factory-startup --python-exit-code 1 --python '.\scripts\build_carriage_phase1.py'
```

主要尺寸集中在脚本顶部的 `P`。大幅修改宽度、窗高或座椅尺寸后，还需审阅与之配套的装饰细节参数和预览相机。本脚本是当前尺寸方案的可编辑生成器，并非覆盖任意车厢尺寸的通用产品配置器。

`exports/carriage_phase1_validation.json` 记录最终数量、包围盒测量、中央导航体积检查、洞口射线检查、GLB 三角面及大小、`.blend` 重新打开和 GLB 导入结果。`renders/phase1_build.log` 保留执行记录。

本阶段结束后等待审阅，不包含植物、动画、额外世界、细化材质或 Three.js 集成。
