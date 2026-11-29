<?php

namespace Database\Seeders;

use App\Models\MultiTenant;
use App\Models\Supplier;
use App\Models\Warehouse;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

/**
 * Seeds the warehouse and suppliers referenced by the pricelist_import/*.csv
 * files (Warehouse = "Warehouse", Supplier = product brand) for every tenant,
 * so the product import can load opening stock.
 *
 * Run: php artisan db:seed --class=WarehouseSupplierSeeder
 * Optionally limit to one tenant: SEED_TENANT_ID=<tenant id> php artisan db:seed --class=WarehouseSupplierSeeder
 */
class WarehouseSupplierSeeder extends Seeder
{
    private const WAREHOUSE = 'Warehouse';

    private const SUPPLIERS = [
        '3 Trees',
        'Alpha Chroma',
        'Arkhon',
        'Durafix',
        'Novtek',
        'Philcore',
        'Phildex',
        'Rain or Shine',
        'Shera',
    ];

    public function run(): void
    {
        $tenantIds = env('SEED_TENANT_ID')
            ? [env('SEED_TENANT_ID')]
            : MultiTenant::pluck('id')->all();

        foreach ($tenantIds as $tenantId) {
            $this->seedWarehouse($tenantId);
            foreach (self::SUPPLIERS as $name) {
                $this->seedSupplier($tenantId, $name);
            }
            $this->command?->info("Seeded warehouse and suppliers for tenant {$tenantId}");
        }
    }

    private function seedWarehouse(string $tenantId): void
    {
        // The importer matches warehouse names case-insensitively, so the
        // default "warehouse" created at tenant registration already counts.
        $exists = Warehouse::withoutGlobalScope('tenant')
            ->where('tenant_id', $tenantId)
            ->whereRaw('LOWER(name) = ?', [strtolower(self::WAREHOUSE)])
            ->exists();

        if (! $exists) {
            Warehouse::create([
                'tenant_id' => $tenantId,
                'name' => self::WAREHOUSE,
                'phone' => '09000000000',
                'country' => 'Philippines',
                'city' => 'Manila',
                'email' => null,
                'zip_code' => null,
            ]);
        }
    }

    private function seedSupplier(string $tenantId, string $name): void
    {
        $exists = Supplier::withoutGlobalScope('tenant')
            ->where('tenant_id', $tenantId)
            ->whereRaw('LOWER(name) = ?', [strtolower($name)])
            ->exists();

        if ($exists) {
            return;
        }

        Supplier::create([
            'tenant_id' => $tenantId,
            'name' => $name,
            'email' => Str::slug($name, '') . '@supplier.local',
            'phone' => '09000000000',
            'country' => 'Philippines',
            'city' => 'Manila',
            'address' => 'Manila, Philippines',
        ]);
    }
}
