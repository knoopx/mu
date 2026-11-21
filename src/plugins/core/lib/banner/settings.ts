import { muSetting } from "../utils/settings";
import { BANNERS_KEY } from "./instances";

export function bannerSetting(env: NodeJS.ProcessEnv = process.env): unknown {
  return muSetting(BANNERS_KEY, env);
}
