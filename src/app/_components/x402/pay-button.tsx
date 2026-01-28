"use client";

import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useAccount, useWalletClient } from "wagmi";
import { x402Client, wrapAxiosWithPayment } from "@x402/axios";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import axios from "axios";

function createX402ClientWithWallet(walletClient: any): x402Client {
  const client = new x402Client();
  registerExactEvmScheme(client, {
    signer: {
      address: walletClient.account.address,
      signTypedData: async (args: any) => {
        return walletClient.signTypedData(args);
      },
    },
  });
  return client;
}

export function PayButton() {
  const [shouldFetch, setShouldFetch] = useState(false);

  const account = useAccount();

  const { data: walletClient } = useWalletClient();
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ["x402-payment"],
    queryFn: async () => {
      if (!walletClient) throw new Error("No wallet connected");

      const x402 = createX402ClientWithWallet(walletClient);
      const api = wrapAxiosWithPayment(axios.create(), x402);
      const response = await api.post("/api/shirts", {
        prompt: "A cool design",
        // ... other fields
      });
      return response.data;
    },
    retry: false,
    enabled: shouldFetch && !!walletClient,
  });

  const handlePayment = () => {
    setShouldFetch(true);
    refetch();
  };

  console.log("data:", data);
  console.log("error:", error);
  const result = error ? JSON.stringify(error, null, 2) : data ? JSON.stringify(data, null, 2) : "";

  return (
    <div className="flex flex-col items-center justify-center h-screen">
      <div className="space-y-4 text-center">
        <div className="text-sm text-gray-500">{account.address}</div>
        <Button onClick={handlePayment} disabled={isLoading || !walletClient}>
          {isLoading ? "Processing..." : !walletClient ? "Connect Wallet" : "Pay"}
        </Button>
        {result && (
          <pre className="p-4 bg-gray-100 rounded text-sm overflow-auto text-center">{result}</pre>
        )}
      </div>
    </div>
  );
}
