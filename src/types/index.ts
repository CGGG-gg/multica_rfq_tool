// AI提取的物品信息
export interface ExtractedItemInfo {
  id?: number;
  itemName: string;
  specification: string;
  material: string;
  length: number | null;
  width: number | null;
  height: number | null;
  crossSection: string;
  crossSectionParams: {
    shape?: string;
    diameter?: number;
    sideLength?: number;
    wallThickness?: number;
    innerWidth?: number;
    innerHeight?: number;
    outerWidth?: number;
    outerHeight?: number;
    additionalParams?: string;
  } | null;
  tolerance: string;
  quantity: number | null;
  unit: string;
  surfaceTreatment: string;
  remarks: string;
  confidence: number;
  isEdited?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

// RQF文档信息
export interface RQFDocument {
  id?: number;
  rqfCode: string;
  title: string;
  companyName?: string;
  contactPerson?: string;
  contactPhone?: string;
  projectDescription?: string;
  deliveryDate?: string;
  paymentTerms?: string;
  quoteDeadline?: string;
  status: "draft" | "published" | "completed" | "cancelled";
  totalItems?: number;
  exportCount?: number;
  createdAt?: Date;
  updatedAt?: Date;
  items?: ExtractedItemInfo[];
}

// 上传响应
export interface UploadResponse {
  success: boolean;
  uploadId?: number;
  items?: ExtractedItemInfo[];
  imageUrls?: string[];
  message?: string;
}

// RQF创建响应
export interface RQFCreateResponse {
  success: boolean;
  rqfId: number;
  rqfCode: string;
  html: string;
  itemCount: number;
}
