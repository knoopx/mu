import type { JSX } from "react";
import { useWindowSize } from "@gpuix/react";
import type {
  PromptTemplate,
  SessionTreeNode,
} from "@earendil-works/pi-coding-agent";
import {
  ProjectSourceProvider,
  type ProjectSource,
} from "../../src/plugins/core/components/ProjectSource";
import {
  RepoSourceProvider,
  type RepoSource,
} from "../../src/plugins/vcs/components/RepoSource";
import {
  ChatApp,
  type ChatAppProps,
} from "../../src/plugins/core/screens/Chat";
import type { TranscriptItem } from "../../src/plugins/core/lib/agent/transcriptState";
import type { ComposerMode } from "../../src/plugins/core/lib/composer/mode";
import type { SessionListRow } from "../../src/plugins/core/lib/session/sessionList";
import { stubChatSession, stubSessionList } from "../chatSource";
import { clockOf } from "../fixtures/turn";
import { contextUsedOf } from "../fixtures/context";
import { STAGE_SOURCE } from "../fixtures/stage";
import { createWindowKeyHandler } from "../../src/window/window";
import { STAGE_REPO } from "../fixtures/repo";
import type { ChatSessionMeta } from "../../src/plugins/core/lib/session/chatSession";
import { stage, type Screen, type StageOptions } from "../harness";

export interface WindowScene {
  items?: TranscriptItem[];
  streaming?: boolean;
  mode?: ComposerMode;
  draft?: string;
  tree?: { tree: SessionTreeNode[]; leafId: string | null };
  now?: number;

  sessionRows?: readonly SessionListRow[];

  promptTemplates?: readonly PromptTemplate[];

  banners?: unknown;

  project?: ProjectSource;

  repo?: RepoSource;

  cwd?: string;
}

export const chatWindow = async (
  scene: WindowScene = {},
  options: StageOptions = {},
): Promise<Screen> => {
  const items = scene.items ?? [];
  const { session } = stubChatSession({
    items,
    streaming: scene.streaming,
    meta: {
      model: "openrouter/anthropic/claude-sonnet-4.5",
      thinking: "xhigh",
      contextUsed: contextUsedOf(items),
      contextTotal: 200_000,
    } satisfies ChatSessionMeta,
    tree: scene.tree,
    ...(scene.promptTemplates === undefined
      ? {}
      : { promptTemplates: scene.promptTemplates }),
  });
  const props: ChatAppProps = {
    cwd: scene.cwd ?? process.cwd(),
    now: scene.now ?? clockOf(items),
    openSession: () => Promise.resolve(session),
    sessionList: stubSessionList({ rows: [...(scene.sessionRows ?? [])] }),
    ...(scene.mode === undefined ? {} : { initialMode: scene.mode }),
    ...(scene.draft === undefined ? {} : { initialInput: scene.draft }),
    ...(scene.banners === undefined ? {} : { banners: scene.banners }),
  };
  const window: WindowProps = {
    ...props,
    project: scene.project ?? STAGE_SOURCE,
    repo: scene.repo ?? STAGE_REPO,
  };
  return stage(<Window {...window} />, {
    width: 1280,
    height: 800,

    windowKeys: createWindowKeyHandler(),
    ...options,
  });
};

export interface WindowProps extends ChatAppProps {
  project: ProjectSource;
  repo: RepoSource;
}

function Window(props: WindowProps): JSX.Element {
  const size = useWindowSize();
  const { project, repo, ...chat } = props;
  return (
    <div
      style={{
        width: size?.width ?? 1280,
        height: size?.height ?? 800,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <ProjectSourceProvider source={project}>
        <RepoSourceProvider source={repo}>
          <ChatApp {...chat} />
        </RepoSourceProvider>
      </ProjectSourceProvider>
    </div>
  );
}
