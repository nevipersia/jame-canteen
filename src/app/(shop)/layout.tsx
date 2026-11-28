import { CartProvider } from "@/components/cart/cart-provider";

export default function ShopLayout({ children }: LayoutProps<"/">) {
  return (
    <CartProvider>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">{children}</div>
    </CartProvider>
  );
}
