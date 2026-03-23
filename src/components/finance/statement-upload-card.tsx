"use client";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Upload, FileSpreadsheet } from "lucide-react";

interface StatementUploadCardProps {
  onUpload: () => void;
}

export function StatementUploadCard({ onUpload }: StatementUploadCardProps) {
  return (
    <Card className="p-5">
      <div className="flex items-start gap-4">
        <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-primary-500/10 flex items-center justify-center">
          <FileSpreadsheet className="w-5 h-5 text-primary-500" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">
            Importar Extrato
          </h3>
          <p className="text-xs text-zinc-500 mt-1">
            Importe transações de extratos bancários ou faturas de cartão (CSV, OFX ou PDF)
          </p>
          <Button
            onClick={onUpload}
            variant="outline"
            size="sm"
            className="mt-3 gap-2"
          >
            <Upload className="w-3.5 h-3.5" />
            Enviar Arquivo
          </Button>
        </div>
      </div>
    </Card>
  );
}
