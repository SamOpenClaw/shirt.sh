import { ConnectWallet } from "@/app/_components/x402/ConnectWallet";
import type { FC } from "react";

interface HeaderProps {
  title?: string;
  className?: string;
}

const Header: FC<HeaderProps> = async ({ title = "My App", className = "" }) => {
  return (
    <header className={`border-b border-gray-100 bg-white/80 backdrop-blur-sm ${className}`}>
      <div className="mx-auto max-w-6xl px-6 lg:px-8">
        <div className="flex h-20 items-center justify-between">
          <div className="flex flex-col">
            <h1 className="font-medium text-gray-900 text-2xl tracking-tight">{title}</h1>
            <p className="text-sm text-gray-500 font-light">
              Agent-first apparel • Checkout in Claude
            </p>
          </div>

          <nav className="flex items-center space-x-4">
            <ConnectWallet />
          </nav>
        </div>
      </div>
    </header>
  );
};

export default Header;
