import React from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import GoogleIcon from "@/components/GoogleIcon";
import { MicrosoftIcon, AppleIcon } from "@/components/ProviderIcons";

const METHODS = [
  { id: "google", label: "Continue with Google", Icon: GoogleIcon },
  { id: "microsoft", label: "Continue with Microsoft", Icon: MicrosoftIcon },
  { id: "apple", label: "Continue with Apple", Icon: AppleIcon }
];

export default function ProviderButtons({ onPick, busy, disabled }) {
  return (
    <div className="space-y-2.5">
      {METHODS.map(({ id, label, Icon }) => (
        <Button
          key={id}
          type="button"
          variant="outline"
          className="w-full h-12 text-sm font-medium"
          onClick={() => onPick(id)}
          disabled={disabled || !!busy}
        >
          {busy === id ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <Icon className="w-5 h-5 mr-2" />
          )}
          {label}
        </Button>
      ))}
    </div>
  );
}