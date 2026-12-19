import { Menu, THEMES } from "@/components/menu/Menu";

/** Home page: pick which game to play. All six games fit on one phone screen. */
export default function GamePicker() {
  return <Menu theme={THEMES.studio} />;
}
