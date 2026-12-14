import type { Metadata } from "next";
import { WalletProvider } from "@/components/WalletProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "AnswerBond",
  description:
    "A bond on an AI agent's factual answer: a challenger who cites a page that clearly contradicts it takes the stake, and GenLayer validators decide. Studio Dev (chain 61997).",
  icons: { icon: `${process.env.NEXT_BASE_PATH || ""}/logo.png` },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <WalletProvider>{children}</WalletProvider>
      </body>
    </html>
  );
}
