import { MenuView } from "@/components/menu/menu-view";
import { getMenu } from "@/lib/menu";

// Pickup menu. Table orders come in through /t/<token> instead.
export default async function PickupMenuPage() {
  const menu = await getMenu();
  return <MenuView menu={menu} table={null} />;
}
