import { StaffNav } from "@/components/staff/staff-nav";

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col pb-16 print:max-w-none print:pb-0">
      {children}
      <StaffNav />
    </div>
  );
}
