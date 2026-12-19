import "@fontsource/noto-serif-sc/600.css";
import "@fontsource/ma-shan-zheng/400.css";
import "./globals.css";
export const metadata = {
  title: "死亡武林 · 江湖行",
  description: "通过 MCP 与 AI 侠客一同行走江湖的回合制文字武侠游戏",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
