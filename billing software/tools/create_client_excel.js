import fs from 'node:fs'
import path from 'node:path'
import XLSX from 'xlsx'

const products = [
  { 'ITEM CODE': 'MT-PIP-001', 'PRODUCT NAME': 'GI Pipe 1 inch Class B', 'BRAND': 'Tata Steel', 'CATEGORY': 'gi_pipes', 'UNIT': 'length', 'PURCHASE RATE': 1200, 'SELLING RATE': 1450, 'MRP': 1500, 'GST %': 18, 'OPENING STOCK': 50, 'MIN STOCK': 10, 'LOCATION': 'Warehouse A1' },
  { 'ITEM CODE': 'MT-PIP-002', 'PRODUCT NAME': 'GI Pipe 1.5 inch Class B', 'BRAND': 'Tata Steel', 'CATEGORY': 'gi_pipes', 'UNIT': 'length', 'PURCHASE RATE': 1800, 'SELLING RATE': 2150, 'MRP': 2200, 'GST %': 18, 'OPENING STOCK': 40, 'MIN STOCK': 8, 'LOCATION': 'Warehouse A1' },
  { 'ITEM CODE': 'MT-PIP-003', 'PRODUCT NAME': 'GI Pipe 2 inch Class C Heavy', 'BRAND': 'Jindal Star', 'CATEGORY': 'gi_pipes', 'UNIT': 'length', 'PURCHASE RATE': 2600, 'SELLING RATE': 3100, 'MRP': 3200, 'GST %': 18, 'OPENING STOCK': 35, 'MIN STOCK': 5, 'LOCATION': 'Warehouse A2' },
  { 'ITEM CODE': 'MT-TUB-001', 'PRODUCT NAME': 'MS Square Tube 1x1 inch 18G', 'BRAND': 'Apollo', 'CATEGORY': 'ms_tubes', 'UNIT': 'feet', 'PURCHASE RATE': 45, 'SELLING RATE': 58, 'MRP': 60, 'GST %': 18, 'OPENING STOCK': 200, 'MIN STOCK': 30, 'LOCATION': 'Section B' },
  { 'ITEM CODE': 'MT-TUB-002', 'PRODUCT NAME': 'MS Square Tube 2x2 inch 16G', 'BRAND': 'Apollo', 'CATEGORY': 'ms_tubes', 'UNIT': 'feet', 'PURCHASE RATE': 110, 'SELLING RATE': 138, 'MRP': 145, 'GST %': 18, 'OPENING STOCK': 150, 'MIN STOCK': 25, 'LOCATION': 'Section B' },
  { 'ITEM CODE': 'MT-TUB-003', 'PRODUCT NAME': 'MS Rectangular Tube 3x1.5 inch', 'BRAND': 'Apollo', 'CATEGORY': 'ms_tubes', 'UNIT': 'feet', 'PURCHASE RATE': 160, 'SELLING RATE': 195, 'MRP': 200, 'GST %': 18, 'OPENING STOCK': 100, 'MIN STOCK': 20, 'LOCATION': 'Section B' },
  { 'ITEM CODE': 'MT-PVC-001', 'PRODUCT NAME': 'PVC Agriculture Pipe 3 inch 6kg', 'BRAND': 'Finolex', 'CATEGORY': 'pvc_pipes', 'UNIT': 'pcs', 'PURCHASE RATE': 420, 'SELLING RATE': 510, 'MRP': 530, 'GST %': 18, 'OPENING STOCK': 80, 'MIN STOCK': 15, 'LOCATION': 'Rack C' },
  { 'ITEM CODE': 'MT-PVC-002', 'PRODUCT NAME': 'PVC Rigid Conduit Pipe 25mm Heavy', 'BRAND': 'Finolex', 'CATEGORY': 'pvc_pipes', 'UNIT': 'pcs', 'PURCHASE RATE': 65, 'SELLING RATE': 85, 'MRP': 90, 'GST %': 18, 'OPENING STOCK': 300, 'MIN STOCK': 50, 'LOCATION': 'Rack C' },
  { 'ITEM CODE': 'MT-PVC-003', 'PRODUCT NAME': 'CPVC Plumbing Pipe 1 inch SDR 11', 'BRAND': 'Ashirvad', 'CATEGORY': 'pvc_pipes', 'UNIT': 'length', 'PURCHASE RATE': 310, 'SELLING RATE': 380, 'MRP': 395, 'GST %': 18, 'OPENING STOCK': 120, 'MIN STOCK': 20, 'LOCATION': 'Rack C3' },
  { 'ITEM CODE': 'MT-FIT-001', 'PRODUCT NAME': 'GI Elbow 1 inch Heavy', 'BRAND': 'Unik', 'CATEGORY': 'fittings', 'UNIT': 'pcs', 'PURCHASE RATE': 45, 'SELLING RATE': 62, 'MRP': 65, 'GST %': 18, 'OPENING STOCK': 150, 'MIN STOCK': 25, 'LOCATION': 'Bin D1' },
  { 'ITEM CODE': 'MT-FIT-002', 'PRODUCT NAME': 'GI Tee 1 inch', 'BRAND': 'Unik', 'CATEGORY': 'fittings', 'UNIT': 'pcs', 'PURCHASE RATE': 60, 'SELLING RATE': 82, 'MRP': 85, 'GST %': 18, 'OPENING STOCK': 100, 'MIN STOCK': 20, 'LOCATION': 'Bin D1' },
  { 'ITEM CODE': 'MT-FIT-003', 'PRODUCT NAME': 'Brass Ball Valve 1 inch', 'BRAND': 'Leader', 'CATEGORY': 'fittings', 'UNIT': 'pcs', 'PURCHASE RATE': 240, 'SELLING RATE': 315, 'MRP': 330, 'GST %': 18, 'OPENING STOCK': 60, 'MIN STOCK': 10, 'LOCATION': 'Shelf E' },
  { 'ITEM CODE': 'MT-VAL-001', 'PRODUCT NAME': 'Cast Iron Gate Valve 2 inch', 'BRAND': 'Leader', 'CATEGORY': 'fittings', 'UNIT': 'pcs', 'PURCHASE RATE': 1250, 'SELLING RATE': 1580, 'MRP': 1650, 'GST %': 18, 'OPENING STOCK': 15, 'MIN STOCK': 3, 'LOCATION': 'Shelf E' },
  { 'ITEM CODE': 'MT-FLG-001', 'PRODUCT NAME': 'MS Flange Table D 2 inch', 'BRAND': 'Generic', 'CATEGORY': 'fittings', 'UNIT': 'pcs', 'PURCHASE RATE': 180, 'SELLING RATE': 240, 'MRP': 250, 'GST %': 18, 'OPENING STOCK': 45, 'MIN STOCK': 10, 'LOCATION': 'Shelf F' },
  { 'ITEM CODE': 'MT-PIP-004', 'PRODUCT NAME': 'Seamless Carbon Steel Pipe 2 inch', 'BRAND': 'Jindal Saw', 'CATEGORY': 'ms_tubes', 'UNIT': 'meter', 'PURCHASE RATE': 850, 'SELLING RATE': 1080, 'MRP': 1120, 'GST %': 18, 'OPENING STOCK': 65, 'MIN STOCK': 12, 'LOCATION': 'Yard 1' },
  { 'ITEM CODE': 'MT-PIP-005', 'PRODUCT NAME': 'ERW Black Steel Pipe 3 inch', 'BRAND': 'Tata Steel', 'CATEGORY': 'ms_tubes', 'UNIT': 'meter', 'PURCHASE RATE': 620, 'SELLING RATE': 790, 'MRP': 820, 'GST %': 18, 'OPENING STOCK': 90, 'MIN STOCK': 15, 'LOCATION': 'Yard 1' },
  { 'ITEM CODE': 'MT-SS-001', 'PRODUCT NAME': 'SS 304 Round Pipe 1.5 inch 16G', 'BRAND': 'Jindal Stainless', 'CATEGORY': 'other', 'UNIT': 'feet', 'PURCHASE RATE': 380, 'SELLING RATE': 475, 'MRP': 495, 'GST %': 18, 'OPENING STOCK': 75, 'MIN STOCK': 15, 'LOCATION': 'Rack S1' },
  { 'ITEM CODE': 'MT-SS-002', 'PRODUCT NAME': 'SS 316 Industrial Pipe 2 inch', 'BRAND': 'Jindal Stainless', 'CATEGORY': 'other', 'UNIT': 'feet', 'PURCHASE RATE': 720, 'SELLING RATE': 890, 'MRP': 920, 'GST %': 18, 'OPENING STOCK': 30, 'MIN STOCK': 5, 'LOCATION': 'Rack S1' },
  { 'ITEM CODE': 'MT-PVC-004', 'PRODUCT NAME': 'UPVC Column Pipe 1.25 inch', 'BRAND': 'Ashirvad', 'CATEGORY': 'pvc_pipes', 'UNIT': 'pcs', 'PURCHASE RATE': 580, 'SELLING RATE': 720, 'MRP': 750, 'GST %': 18, 'OPENING STOCK': 40, 'MIN STOCK': 8, 'LOCATION': 'Rack C2' },
  { 'ITEM CODE': 'MT-HDPE-001', 'PRODUCT NAME': 'HDPE Coil Pipe 63mm PN6', 'BRAND': 'Supreme', 'CATEGORY': 'pvc_pipes', 'UNIT': 'meter', 'PURCHASE RATE': 82, 'SELLING RATE': 105, 'MRP': 110, 'GST %': 18, 'OPENING STOCK': 500, 'MIN STOCK': 100, 'LOCATION': 'Outdoor Storage' }
]

const worksheet = XLSX.utils.json_to_sheet(products)
const workbook = XLSX.utils.book_new()
XLSX.utils.book_append_sheet(workbook, worksheet, 'Product Inventory')

const assetsDir = path.resolve('assets')
if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true })

const targetFile = path.join(assetsDir, 'Murali_Traders_Product_List.xlsx')
XLSX.writeFile(workbook, targetFile)

console.log(`Created sample client product Excel file at: ${targetFile}`)
