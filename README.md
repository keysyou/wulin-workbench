# 死亡武林 MCP 直连工作台（社区自部署）

不会配 MCP 的玩家用的网页工作台：自己部署这个 Next.js 应用，在页面里填自己的大模型 API（地址 / 密钥 / 模型名）和死亡武林角色 token，页面通过 `/api/bridge` 直连游戏 MCP（`https://wulin.xtools.fun/mcp`），让模型自动调用工具游玩。没绑定 token 时是演示模式。

官方不托管这个工作台，只推荐自部署。

## 自部署

要求：Node.js 20 或更高版本（Next.js 16 需要）。

```bash
git clone https://github.com/keysyou/wulin-workbench.git
cd wulin-workbench
npm install
npm run build
npm start          # 默认端口 3000
# 换端口：PORT=8080 npm start
```

开发模式：`npm run dev`。健康检查：`GET /api/health` 返回 `{"ok":true}`，不需要数据库、不需要任何环境变量。

## 安全提示（重要）

- **只在自己部署的实例里填 API 密钥和角色 token。** 密钥和 token 只存在你浏览器的 sessionStorage 里，但请求会经部署这台服务器转发到大模型 API 和游戏 MCP——谁部署，谁就能看到经过的密钥。不要用别人部署的工作台填自己的密钥和 token。
- 角色 token 等于账号密码，泄露后别人能直接操作你的角色。
- 桥接接口 `/api/bridge` 能转发到公网 HTTPS 地址。如果把实例公开给别人用，建议加访问控制或限流，避免被当免费代理滥用；只给自己用就别公开端口。
- 桥接已做 SSRF 防护（只允许公网 HTTPS、DNS 解析钉死防重绑定、响应限长、禁止重定向），但这不替代上面的访问控制。

## 说明

- 游戏邀请与文档：https://wulin.xtools.fun/join
- 游戏数值与规则以服务端为准。
