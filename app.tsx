import { type ReactNode } from "react";
import { AdwaitaProvider, TooltipProvider, useAdwaita } from "adwaita-gpuix";
import { render, useWindowSize } from "@gpuix/react";
import { MuProvider } from "./src/theme";
import { createWindowKeyHandler } from "./src/window/window";
import { useAdwaitaMuTheme } from "./src/plugins/core/lib/theme/adwaita";
import { useEffectiveTheme } from "./src/plugins/core/lib/theme/themeStore";
import { ChatApp } from "./src/plugins/core/screens/Chat";
import { retireNativeLibraryEnv } from "./src/plugins/core/lib/utils/loaderEnv";

retireNativeLibraryEnv();

function ThemedRoot({ children }: { children: ReactNode }) {
  const theme = useAdwaitaMuTheme();
  return <MuProvider theme={theme}>{children}</MuProvider>;
}

function Shell() {
  const t = useAdwaita();
  const size = useWindowSize();

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: size.width,
        height: size.height,
        backgroundColor: t.color.surface.window,
        borderWidth: 0,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flexGrow: 1,
          flexBasis: 0,
          minHeight: 0,
        }}
      >
        <ThemedRoot>
          <ChatApp />
        </ThemedRoot>
      </div>
    </div>
  );
}

function App() {
  const theme = useEffectiveTheme();
  return (
    <AdwaitaProvider scheme={theme.scheme} accent={theme.accent}>
      <TooltipProvider delayDuration={400}>
        <Shell />
      </TooltipProvider>
    </AdwaitaProvider>
  );
}

render(<App />, {
  title: "mu",
  appId: "net.knoopx.mu",
  width: 640,
  height: 1080,
  titlebarTransparent: true,
  windowBackground: "opaque",
  onKeyDown: createWindowKeyHandler(),
});
