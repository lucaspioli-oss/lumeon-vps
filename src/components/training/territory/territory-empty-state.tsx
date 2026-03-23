"use client";

export function TerritoryEmptyState() {
  return (
    <div className="text-center py-16 px-6">
      <p className="text-5xl mb-4">🗺️</p>
      <h3 className="text-lg font-bold text-zinc-100 mb-2">
        Conquiste seu Território
      </h3>
      <p className="text-sm text-zinc-400 mb-6 max-w-sm mx-auto">
        Comece a correr para capturar hexágonos no mapa. Compita com amigos pelo domínio da cidade!
      </p>
      <div className="space-y-3 text-sm text-zinc-500 max-w-xs mx-auto text-left">
        <div className="flex items-start gap-2">
          <span className="text-primary-400 mt-0.5">1.</span>
          <span>Registre uma corrida ou conecte o Strava na aba Corrida</span>
        </div>
        <div className="flex items-start gap-2">
          <span className="text-primary-400 mt-0.5">2.</span>
          <span>Sua rota captura hexágonos automaticamente</span>
        </div>
        <div className="flex items-start gap-2">
          <span className="text-primary-400 mt-0.5">3.</span>
          <span>Amigos podem roubar seus hexágonos correndo na mesma área</span>
        </div>
      </div>
    </div>
  );
}
