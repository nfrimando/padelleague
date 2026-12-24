import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Reset password | Padel League PH",
  robots: { index: false, follow: false },
};

export default function ResetPasswordLayout({ children }: { children: React.ReactNode }) {
  return children;
}
