# USDA FoodData Central — origem e licença

Fonte dos dados de alimentos em **inglês nativo** importados na Fase 3 do plano
i18n (`docs/i18n-data-plan.md`, Bloco A), via `scripts/seed-usda.mjs`.

## Fonte oficial

- **Programa:** USDA FoodData Central — U.S. Department of Agriculture,
  Agricultural Research Service.
- **Portal:** https://fdc.nal.usda.gov/
- **Página de download:** https://fdc.nal.usda.gov/download-datasets.html

## Datasets baixados

| Dataset | Arquivo (zip) | Data | data_type usado | Itens finais |
|---------|---------------|------|-----------------|--------------|
| SR Legacy | `FoodData_Central_sr_legacy_food_csv_2018-04.zip` | 2018-04 | `sr_legacy_food` | ~7.793 |
| Foundation Foods | `FoodData_Central_foundation_food_csv_2025-04-24.zip` | 2025-04-24 | `foundation_food` | ~411 |

URLs diretas (HTTP 200, `application/zip`):
- https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip
- https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_foundation_food_csv_2025-04-24.zip

> No Foundation Foods, o `food.csv` traz dezenas de milhares de linhas que são
> **amostras/aquisições** (`sample_food`, `market_acquisition`, `sub_sample_food`,
> `agricultural_acquisition`) usadas na derivação analítica. O import usa
> **apenas** `data_type = foundation_food` (os alimentos finais).

## Licença

USDA FoodData Central é de **domínio público**. Conforme a política de dados do
USDA/ARS e os termos do FoodData Central:

> "Suggested citation: U.S. Department of Agriculture, Agricultural Research
> Service. FoodData Central, [ano]. fdc.nal.usda.gov."
>
> "FoodData Central data are in the public domain and there are no restrictions
> on their use. Attribution to FoodData Central is appreciated."

Equivale a **CC0 / domínio público** — uso livre, sem restrições. Atribuição
apreciada (registrada aqui e no cabeçalho de `scripts/seed-usda.mjs`).

## Como regenerar

```bash
mkdir -p scripts/data/usda && cd scripts/data/usda
curl -sL -o sr_legacy.zip  "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip"
curl -sL -o foundation.zip "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_foundation_food_csv_2025-04-24.zip"
unzip -o -q sr_legacy.zip && unzip -o -q foundation.zip
```

Os `.zip` e os `.csv` extraídos **não** vão para o git (são grandes; ver
`.gitignore`). Este `USDA-SOURCE.md` documenta como reobtê-los.

## Mapeamento de nutrientes (por 100 g)

| Campo Food | nutrient_id USDA |
|------------|------------------|
| caloriesKcal | 1008 (Energy kcal) → 2048 → 2047 (Atwater) → 4/4/9 |
| proteinG | 1003 |
| carbsG | 1005 (Carbohydrate, by difference) |
| fatG | 1004 (Total lipid) |
| fiberG | 1079 |
| sugarG | 2000 (Sugars, Total) → 1063 (NLEA) |
| sodiumMg | 1093 |
| calciumMg | 1087 |
| ironMg | 1089 |
