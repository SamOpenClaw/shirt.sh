"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { type TCreateShirt, type TShirtJob, CreateShirtBody } from "@/lib/contracts/shirt";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useWalletClient } from "wagmi";
import { x402Client, wrapAxiosWithPayment } from "@x402/axios";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import axios from "axios";

type Mode = "prompt" | "image";

type FormData = {
  prompt: string;
  size: string;
  color: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  country: string;
  region: string;
  address1: string;
  address2: string;
  city: string;
  zip: string;
};

export function CreateShirtForm() {
  const { data: walletClient } = useWalletClient();
  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [mode, setMode] = useState<Mode>("prompt");
  const [imageFile, setImageFile] = useState<string>("");
  const [imageUrl, setImageUrl] = useState("");

  const [formData, setFormData] = useState(() => {
    // Try to load saved address from localStorage
    if (typeof window !== "undefined") {
      const savedAddress = localStorage.getItem("shirtslop-address");
      if (savedAddress) {
        try {
          const parsed = JSON.parse(savedAddress);
          return {
            prompt: "",
            size: "XL",
            color: "White",
            ...parsed,
          };
        } catch (e) {
          console.error("Failed to parse saved address:", e);
        }
      }
    }

    // Default empty address
    return {
      prompt: "",
      size: "XL",
      color: "White",
      first_name: "",
      last_name: "",
      email: "",
      phone: "",
      country: "US",
      region: "",
      address1: "",
      address2: "",
      city: "",
      zip: "",
    };
  });

  // Auto-open address edit form if no address is saved
  useEffect(() => {
    if (!formData.first_name || !formData.address1 || !formData.email) {
      setIsEditingAddress(true);
    }
  }, []);

  // Create x402 client with wallet signer
  const createX402ClientWithWallet = (wc: NonNullable<typeof walletClient>) => {
    const client = new x402Client();
    registerExactEvmScheme(client, {
      signer: {
        address: wc.account.address,
        signTypedData: async (args: any) => {
          return wc.signTypedData(args);
        },
      },
    });
    return client;
  };

  // Type-safe mutation for prompt-based shirts
  const createShirtMutation = useMutation({
    mutationFn: async (data: TCreateShirt) => {
      if (!walletClient) {
        throw new Error("Wallet not connected");
      }

      const validated = CreateShirtBody.parse(data);
      const x402 = createX402ClientWithWallet(walletClient);
      const api = wrapAxiosWithPayment(axios.create(), x402);

      const response = await api.post("/api/shirts", validated);

      if (response.status === 200) {
        return response.data as TShirtJob;
      } else {
        throw response.data;
      }
    },
  });

  // Type-safe mutation for image-based shirts
  const createShirtFromImageMutation = useMutation({
    mutationFn: async (data: {
      imageUrl: string;
      size: string;
      color: string;
      address_to: any;
    }) => {
      if (!walletClient) {
        throw new Error("Wallet not connected");
      }

      const x402 = createX402ClientWithWallet(walletClient);
      const api = wrapAxiosWithPayment(axios.create(), x402);

      const response = await api.post("/api/shirts/from-image", data);

      if (response.status === 200) {
        return response.data as TShirtJob;
      } else {
        throw response.data;
      }
    },
  });

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImageFile(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleImageDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImageFile(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData.items;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) {
          const reader = new FileReader();
          reader.onloadend = () => {
            setImageFile(reader.result as string);
          };
          reader.readAsDataURL(file);
        }
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const addressPayload = {
      first_name: formData.first_name,
      last_name: formData.last_name,
      email: formData.email,
      phone: formData.phone || undefined,
      country: formData.country,
      region: formData.region,
      address1: formData.address1,
      address2: formData.address2,
      city: formData.city,
      zip: formData.zip,
    };

    if (mode === "prompt") {
      // Prompt-based creation
      const payload: TCreateShirt = {
        prompt: formData.prompt,
        size: formData.size as "S" | "M" | "L" | "XL" | "2XL" | "3XL" | "4XL" | "5XL",
        color: formData.color as "Black" | "White",
        address_to: addressPayload,
      };
      createShirtMutation.mutate(payload);
    } else {
      // Image-based creation
      const finalImageUrl = imageFile || imageUrl;
      if (!finalImageUrl) {
        alert("Please provide an image");
        return;
      }

      const payload = {
        imageUrl: finalImageUrl,
        size: formData.size,
        color: formData.color,
        address_to: addressPayload,
      };
      createShirtFromImageMutation.mutate(payload);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData((prev: FormData) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-6 bg-gradient-to-br from-gray-50 via-white to-gray-50">
      <div className="w-full max-w-3xl space-y-12">
        {/* Hero Section */}
        <div className="text-center space-y-4 pt-8">
          <h2 className="font-light text-gray-900 text-4xl tracking-tight">
            Custom shirts, designed by AI
          </h2>
          <p className="text-gray-600 text-lg font-light max-w-2xl mx-auto">
            Give your agent a prompt, or upload an image. We'll generate and ship your design for{" "}
            <span className="font-medium text-gray-900">$20</span>.
          </p>
          <div className="flex items-center justify-center gap-3 text-sm text-gray-500 font-light pt-2">
            <span className="flex items-center gap-1.5">
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M13 10V3L4 14h7v7l9-11h-7z"
                />
              </svg>
              x402 payments
            </span>
            <span className="text-gray-300">•</span>
            <span className="flex items-center gap-1.5">
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                />
              </svg>
              llms.txt compatible
            </span>
          </div>
        </div>

        {/* Main Form Card */}
        <Card className="border-gray-200 shadow-sm">
          <CardContent className="pt-8">
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Mode Toggle */}
              <div className="flex gap-1 p-1 bg-gray-50 rounded-lg border border-gray-100">
                <button
                  type="button"
                  onClick={() => setMode("prompt")}
                  className={`flex-1 py-2.5 px-4 rounded-md text-sm font-light transition-all ${
                    mode === "prompt"
                      ? "bg-white shadow-sm text-gray-900 font-normal"
                      : "text-gray-500 hover:text-gray-900"
                  }`}
                >
                  Generate with AI
                </button>
                <button
                  type="button"
                  onClick={() => setMode("image")}
                  className={`flex-1 py-2.5 px-4 rounded-md text-sm font-light transition-all ${
                    mode === "image"
                      ? "bg-white shadow-sm text-gray-900 font-normal"
                      : "text-gray-500 hover:text-gray-900"
                  }`}
                >
                  Upload Image
                </button>
              </div>

              {/* Prompt Section */}
              {mode === "prompt" ? (
                <div className="space-y-3">
                  <label
                    htmlFor="prompt"
                    className="text-sm font-light text-gray-700 leading-relaxed"
                  >
                    Describe your design
                  </label>
                  <Textarea
                    id="prompt"
                    name="prompt"
                    value={formData.prompt}
                    onChange={handleChange}
                    placeholder="A minimalist line drawing of mountains at sunset, black ink on white"
                    required
                    minLength={10}
                    maxLength={4000}
                    rows={4}
                    className="resize-none font-light text-gray-900 border-gray-200 focus:border-gray-400 focus:ring-0"
                  />
                  <p className="text-xs text-gray-500 font-light">
                    The AI works best with clear, detailed descriptions
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <label className="text-sm font-light text-gray-700">
                    Upload or paste your image
                  </label>

                  {/* Drag & Drop Zone */}
                  <div
                    onDrop={handleImageDrop}
                    onDragOver={(e) => e.preventDefault()}
                    onPaste={handlePaste}
                    className="border-2 border-dashed border-gray-200 rounded-lg p-12 text-center hover:border-gray-400 transition-colors cursor-pointer bg-gray-50/50"
                  >
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageFile}
                      className="hidden"
                      id="image-upload"
                    />
                    <label htmlFor="image-upload" className="cursor-pointer">
                      <div className="space-y-3">
                        <div className="text-gray-600 font-light">
                          Drop your image here, or click to browse
                        </div>
                        <div className="text-xs text-gray-500 font-light">
                          PNG, JPG, or GIF • Max 10MB
                        </div>
                      </div>
                    </label>
                  </div>

                  {/* Or Image URL */}
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t border-gray-200" />
                    </div>
                    <div className="relative flex justify-center text-xs">
                      <span className="bg-white px-3 text-gray-500 font-light">
                        Or paste a URL
                      </span>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Input
                      id="imageUrl"
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="https://example.com/design.png"
                      className="font-light border-gray-200 focus:border-gray-400 focus:ring-0"
                    />
                  </div>

                  {/* Preview */}
                  {(imageFile || imageUrl) && (
                    <div className="border border-gray-200 rounded-lg p-6 bg-gray-50">
                      <p className="text-sm font-light text-gray-600 mb-3">Preview</p>
                      <img
                        src={imageFile || imageUrl}
                        alt="Preview"
                        className="w-full max-w-md mx-auto rounded-lg border border-gray-200 shadow-sm"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Size and Color Selection */}
              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-3">
                  <label htmlFor="size" className="text-sm font-light text-gray-700">
                    Size
                  </label>
                  <select
                    id="size"
                    name="size"
                    value={formData.size}
                    onChange={(e) =>
                      setFormData((prev: FormData) => ({ ...prev, size: e.target.value }))
                    }
                    className="w-full p-2.5 border border-gray-200 rounded-md bg-white font-light text-gray-900 focus:border-gray-400 focus:ring-0"
                  >
                    <option value="S">Small</option>
                    <option value="M">Medium</option>
                    <option value="L">Large</option>
                    <option value="XL">X-Large</option>
                    <option value="2XL">2X-Large</option>
                    <option value="3XL">3X-Large</option>
                    <option value="4XL">4X-Large</option>
                    <option value="5XL">5X-Large</option>
                  </select>
                </div>
                <div className="space-y-3">
                  <label htmlFor="color" className="text-sm font-light text-gray-700">
                    Color
                  </label>
                  <select
                    id="color"
                    name="color"
                    value={formData.color}
                    onChange={(e) =>
                      setFormData((prev: FormData) => ({
                        ...prev,
                        color: e.target.value,
                      }))
                    }
                    className="w-full p-2.5 border border-gray-200 rounded-md bg-white font-light text-gray-900 focus:border-gray-400 focus:ring-0"
                  >
                    <option value="Black">Black</option>
                    <option value="White">White</option>
                  </select>
                </div>
              </div>

              {/* Divider */}
              <div className="relative py-4">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-gray-200" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-white px-4 text-gray-500 font-light tracking-wide">
                    Shipping Details
                  </span>
                </div>
              </div>

              {/* Address Section - Collapsed or Expanded */}
              {!isEditingAddress ? (
                // Collapsed View
                <div className="p-6 bg-gray-50 rounded-lg border border-gray-100 space-y-3">
                  <div className="flex items-start justify-between">
                    <div className="space-y-1.5">
                      <p className="font-normal text-gray-900">
                        {formData.first_name} {formData.last_name}
                      </p>
                      <p className="text-sm text-gray-600 font-light">
                        {formData.address1}
                        {formData.address2 && `, ${formData.address2}`}
                      </p>
                      <p className="text-sm text-gray-600 font-light">
                        {formData.city}, {formData.region} {formData.zip}
                      </p>
                      <p className="text-sm text-gray-600 font-light">{formData.country}</p>
                      <p className="text-sm text-gray-600 font-light">{formData.email}</p>
                      {formData.phone && (
                        <p className="text-sm text-gray-600 font-light">{formData.phone}</p>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIsEditingAddress(true)}
                      className="border-gray-200 text-gray-700 hover:bg-gray-50 font-light"
                    >
                      Edit
                    </Button>
                  </div>
                </div>
              ) : (
                // Expanded Edit View
                <div className="space-y-4">
                  {/* Name Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label htmlFor="first_name" className="text-sm font-light text-gray-700">
                        First Name
                      </label>
                      <Input
                        id="first_name"
                        name="first_name"
                        value={formData.first_name}
                        onChange={handleChange}
                        placeholder="John"
                        required
                        className="font-light border-gray-200 focus:border-gray-400 focus:ring-0"
                      />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="last_name" className="text-sm font-light text-gray-700">
                        Last Name
                      </label>
                      <Input
                        id="last_name"
                        name="last_name"
                        value={formData.last_name}
                        onChange={handleChange}
                        placeholder="Doe"
                        required
                        className="font-light border-gray-200 focus:border-gray-400 focus:ring-0"
                      />
                    </div>
                  </div>

                  {/* Contact Fields */}
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label htmlFor="email" className="text-sm font-light text-gray-700">
                        Email
                      </label>
                      <Input
                        id="email"
                        name="email"
                        type="email"
                        value={formData.email}
                        onChange={handleChange}
                        placeholder="john@example.com"
                        required
                        className="font-light border-gray-200 focus:border-gray-400 focus:ring-0"
                      />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="phone" className="text-sm font-light text-gray-700">
                        Phone <span className="text-gray-400 font-light">(Optional)</span>
                      </label>
                      <Input
                        id="phone"
                        name="phone"
                        type="tel"
                        value={formData.phone}
                        onChange={handleChange}
                        placeholder="+1 (555) 123-4567"
                        className="font-light border-gray-200 focus:border-gray-400 focus:ring-0"
                      />
                    </div>
                  </div>

                  {/* Address Fields */}
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label htmlFor="address1" className="text-sm font-light text-gray-700">
                        Street Address
                      </label>
                      <Input
                        id="address1"
                        name="address1"
                        value={formData.address1}
                        onChange={handleChange}
                        placeholder="123 Main Street"
                        required
                        className="font-light border-gray-200 focus:border-gray-400 focus:ring-0"
                      />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="address2" className="text-sm font-light text-gray-700">
                        Apartment, suite, etc.{" "}
                        <span className="text-gray-400 font-light">(Optional)</span>
                      </label>
                      <Input
                        id="address2"
                        name="address2"
                        value={formData.address2}
                        onChange={handleChange}
                        placeholder="Apt 4B"
                        className="font-light border-gray-200 focus:border-gray-400 focus:ring-0"
                      />
                    </div>
                  </div>

                  {/* City, Region, Zip */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <label htmlFor="city" className="text-sm font-light text-gray-700">
                        City
                      </label>
                      <Input
                        id="city"
                        name="city"
                        value={formData.city}
                        onChange={handleChange}
                        placeholder="New York"
                        required
                        className="font-light border-gray-200 focus:border-gray-400 focus:ring-0"
                      />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="region" className="text-sm font-light text-gray-700">
                        State/Region
                      </label>
                      <Input
                        id="region"
                        name="region"
                        value={formData.region}
                        onChange={handleChange}
                        placeholder="NY"
                        className="font-light border-gray-200 focus:border-gray-400 focus:ring-0"
                      />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="zip" className="text-sm font-light text-gray-700">
                        ZIP Code
                      </label>
                      <Input
                        id="zip"
                        name="zip"
                        value={formData.zip}
                        onChange={handleChange}
                        placeholder="10001"
                        required
                        className="font-light border-gray-200 focus:border-gray-400 focus:ring-0"
                      />
                    </div>
                  </div>

                  {/* Country */}
                  <div className="space-y-2">
                    <label htmlFor="country" className="text-sm font-light text-gray-700">
                      Country Code
                    </label>
                    <Input
                      id="country"
                      name="country"
                      value={formData.country}
                      onChange={handleChange}
                      placeholder="US"
                      required
                      maxLength={2}
                      className="uppercase font-light border-gray-200 focus:border-gray-400 focus:ring-0"
                    />
                    <p className="text-xs text-gray-500 font-light">
                      2-letter ISO code (US, CA, GB, DE, etc.)
                    </p>
                  </div>

                  {/* Save Button */}
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      // Save address to localStorage
                      const addressData = {
                        first_name: formData.first_name,
                        last_name: formData.last_name,
                        email: formData.email,
                        phone: formData.phone,
                        country: formData.country,
                        region: formData.region,
                        address1: formData.address1,
                        address2: formData.address2,
                        city: formData.city,
                        zip: formData.zip,
                      };
                      localStorage.setItem("shirtslop-address", JSON.stringify(addressData));
                      setIsEditingAddress(false);
                    }}
                    className="w-full bg-gray-100 text-gray-700 hover:bg-gray-200 border-0 font-light"
                  >
                    Save Address
                  </Button>
                </div>
              )}

              {/* Submit Button */}
              <Button
                type="submit"
                disabled={
                  mode === "prompt"
                    ? createShirtMutation.isPending
                    : createShirtFromImageMutation.isPending
                }
                className="w-full bg-gray-900 hover:bg-gray-800 text-white font-light py-6 text-base"
                size="lg"
              >
                {(
                  mode === "prompt"
                    ? createShirtMutation.isPending
                    : createShirtFromImageMutation.isPending
                ) ? (
                  <>
                    <svg
                      className="animate-spin -ml-1 mr-3 h-5 w-5 text-white"
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      ></circle>
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      ></path>
                    </svg>
                    Processing payment...
                  </>
                ) : (
                  "Create & Ship — $20"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Success Result */}
        {((mode === "prompt" && createShirtMutation.isSuccess && createShirtMutation.data) ||
          (mode === "image" &&
            createShirtFromImageMutation.isSuccess &&
            createShirtFromImageMutation.data)) && (
          <Card className="border-green-200 bg-green-50/50">
            <CardHeader>
              <CardTitle className="text-green-900 font-normal flex items-center gap-2">
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                    clipRule="evenodd"
                  />
                </svg>
                Order Placed
              </CardTitle>
            </CardHeader>
            <CardContent>
              <pre className="p-4 bg-white border border-green-200 rounded text-sm overflow-auto font-light">
                {JSON.stringify(
                  mode === "prompt" ? createShirtMutation.data : createShirtFromImageMutation.data,
                  null,
                  2,
                )}
              </pre>
            </CardContent>
          </Card>
        )}

        {/* Error Result */}
        {(createShirtMutation.isError || createShirtFromImageMutation.isError) && (
          <Card className="border-red-200 bg-red-50/50">
            <CardHeader>
              <CardTitle className="text-red-900 font-normal">Error</CardTitle>
              <CardDescription className="text-red-800 font-light">
                {
                  // Prefer nested error message, else top-level, else JSON, else fallback text
                  (() => {
                    const err =
                      mode === "prompt"
                        ? createShirtMutation.error
                        : createShirtFromImageMutation.error;

                    // Tanstack error object can be: unknown, object, string, etc
                    if (typeof err === "string") return err;
                    if (!err) return "An error occurred";

                    // Try form: .error.message
                    if (
                      typeof (err as any)?.error?.message === "string" &&
                      (err as any).error.message.trim()
                    )
                      return (err as any).error.message;

                    // Try form: .message
                    if (typeof (err as any)?.message === "string" && (err as any).message.trim())
                      return (err as any).message;

                    // Try Zod issues
                    if (Array.isArray((err as any)?.error?.details)) {
                      return (err as any).error.details
                        .map((i: any) =>
                          typeof i?.message === "string" ? i.message : JSON.stringify(i),
                        )
                        .join(", ");
                    }

                    // Show JSON if not empty object
                    const asJson = JSON.stringify(err, null, 2);
                    if (asJson && asJson !== "{}") return asJson;

                    // Last resort
                    return "An error occurred";
                  })()
                }
              </CardDescription>
            </CardHeader>
            <CardContent>
              <pre className="text-xs overflow-auto p-4 bg-white border border-red-200 rounded font-light">
                {JSON.stringify(
                  mode === "prompt"
                    ? createShirtMutation.error
                    : createShirtFromImageMutation.error,
                  null,
                  2,
                )}
              </pre>
            </CardContent>
          </Card>
        )}

        {/* Footer */}
        <div className="text-center space-y-3 pb-12">
          <p className="text-sm text-gray-500 font-light">
            Built for agents • Powered by{" "}
            <a
              href="https://x402.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-gray-700 hover:text-gray-900 underline decoration-gray-300 hover:decoration-gray-500 transition-colors"
            >
              x402
            </a>
          </p>
          <p className="text-xs text-gray-400 font-light">
            <a
              href="/llms.txt"
              target="_blank"
              className="hover:text-gray-600 transition-colors"
            >
              llms.txt
            </a>
            {" • "}
            <a
              href="https://github.com/rsproule/shirt.sh"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-gray-600 transition-colors"
            >
              open source
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
