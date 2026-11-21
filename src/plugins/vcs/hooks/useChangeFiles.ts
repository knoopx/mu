import { useCallback, useRef, useState } from "react";
import { useRepoSource } from "../components/RepoSource";
import { imageDataUrl, isImageFile } from "../lib/preview";
import { type Change, type FileChange } from "adwaita-gpuix";

export interface ChangeImage {
  path: string;

  before: string;

  after: string;

  beforeBytes: number;

  afterBytes: number;

  loading: boolean;
}

export interface ChangeFiles {
  files: FileChange[];
  fileSel: number;
  patch: string;
  image: ChangeImage | null;

  show(change: Change | undefined, fileIndex?: number): Promise<void>;

  select(change: Change | undefined, index: number): void;

  setFileSel(index: number): void;
}

export function useChangeFiles(): ChangeFiles {
  const [files, setFiles] = useState<FileChange[]>([]);
  const [fileSel, setFileSel] = useState(0);
  const [patch, setPatch] = useState("");
  const [image, setImage] = useState<ChangeImage | null>(null);

  const readRef = useRef({ files, fileSel });
  readRef.current = { files, fileSel };

  const source = useRepoSource();

  const seqRef = useRef(0);

  const readImage = useCallback(
    async (changeId: string, path: string, seq: number): Promise<void> => {
      setImage({
        path,
        before: "",
        after: "",
        beforeBytes: 0,
        afterBytes: 0,
        loading: true,
      });
      const [before, after] = await Promise.all([
        source.fileBytes(changeId, path, "parent"),
        source.fileBytes(changeId, path, "change"),
      ]);
      if (seq !== seqRef.current) return;
      setImage({
        path,
        before: before === null ? "" : imageDataUrl(before, path),
        after: after === null ? "" : imageDataUrl(after, path),
        beforeBytes: before?.length ?? 0,
        afterBytes: after?.length ?? 0,
        loading: false,
      });
    },
    [source],
  );

  const read = useCallback(
    async (
      change: Change,
      path: string | undefined,
      seq: number,
    ): Promise<void> => {
      const isPicture = path !== undefined && isImageFile(path);
      const next =
        path === undefined ? "" : await source.diff(change.change_id, path);
      if (seq !== seqRef.current) return;
      setPatch(next);
      if (!isPicture || path === undefined) {
        setImage(null);
        return;
      }
      await readImage(change.change_id, path, seq);
    },
    [readImage, source],
  );

  const show = useCallback(
    async (change: Change | undefined, fileIndex?: number): Promise<void> => {
      const seq = ++seqRef.current;
      if (change === undefined) {
        setFiles([]);
        setFileSel(0);
        setPatch("");
        setImage(null);
        return;
      }
      const fs = await source.changedFiles(change.change_id);
      if (seq !== seqRef.current) return;
      setFiles(fs);
      const wanted =
        fileIndex ??
        Math.max(0, Math.min(readRef.current.fileSel, fs.length - 1));
      setFileSel(wanted);
      await read(change, fs[wanted]?.path, seq);
    },
    [read, source],
  );

  const select = useCallback(
    (change: Change | undefined, index: number): void => {
      const seq = ++seqRef.current;
      setFileSel(index);
      if (change === undefined) return;
      void read(change, readRef.current.files[index]?.path, seq);
    },
    [read],
  );

  return {
    files,
    fileSel,
    patch,
    image,
    show,
    select,
    setFileSel,
  };
}
