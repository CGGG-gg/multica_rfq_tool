import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router";
import { trpc } from "@/providers/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { Toaster } from "@/components/ui/sonner";
import type { ExtractedItemInfo } from "@/types";
import {
  ArrowLeft,
  ArrowRight,
  FileText,
  Download,
  Table,
  Printer,
  Loader2,
  Building2,
  User,
  Phone,
  Calendar,
  ClipboardList,
  CreditCard,
  Play,
  AlertCircle,
} from "lucide-react";

// 演示数据 - 亚克力定制周边（数量待议）
const DEMO_ITEMS: ExtractedItemInfo[] = [
  { itemName: "亚克力异形贴纸", specification: "5cm定制款", material: "亚克力PMMA透明板材（厚度2-3mm）", length: null, width: 50, height: 50, crossSection: "异形激光裁切", crossSectionParams: { shape: "异形", additionalParams: "按图案轮廓激光裁切，描边宽度2mm" }, tolerance: "±0.5mm", quantity: null, unit: "个", surfaceTreatment: "UV彩色印刷+双面覆防静电保护膜", remarks: "图案按客户提供设计稿，CNC激光裁切边缘光滑无毛刺", confidence: 0.92 },
  { itemName: "亚克力大立牌", specification: "270mm展示款", material: "亚克力PMMA透明板材（厚度3-5mm）", length: null, width: 270, height: 270, crossSection: "异形裁切+底座插槽", crossSectionParams: { shape: "异形", additionalParams: "底部留3mm插槽配亚克力底座" }, tolerance: "±1mm", quantity: null, unit: "套", surfaceTreatment: "UV彩色印刷+CNC精雕边+覆亮膜", remarks: "含配套亚克力底座，独立OPP袋包装，图案双面印刷不褪色", confidence: 0.88 },
  { itemName: "迷你亚克力贴纸", specification: "15mm迷你款", material: "亚克力PMMA透明板材（厚度1-2mm）", length: null, width: 15, height: 15, crossSection: "异形激光微切", crossSectionParams: { shape: "异形", additionalParams: "最小尺寸激光微切精度0.3mm" }, tolerance: "±0.3mm", quantity: null, unit: "个", surfaceTreatment: "UV印刷+背胶", remarks: "自带背胶可直接粘贴，适用于手账/手机壳/礼品装饰", confidence: 0.85 },
  { itemName: "亚克力挂件", specification: "50mm挂饰款", material: "亚克力PMMA透明板材（厚度2-3mm）", length: null, width: 50, height: 50, crossSection: "异形裁切+顶部打孔", crossSectionParams: { shape: "异形", additionalParams: "顶部打4mm孔配金属挂扣+珠链" }, tolerance: "±0.5mm", quantity: null, unit: "套", surfaceTreatment: "双面UV印刷+覆亮膜", remarks: "含金属挂扣和珠链配件，双面图案一致，透光率≥92%", confidence: 0.86 },
  { itemName: "亚克力摇摇乐立牌", specification: "80mm双层款", material: "亚克力PMMA透明板材（双层结构）", length: null, width: 80, height: 80, crossSection: "异形裁切+中空内嵌层", crossSectionParams: { shape: "异形", additionalParams: "双层中空结构，中间夹层可晃动" }, tolerance: "±0.5mm", quantity: null, unit: "套", surfaceTreatment: "UV印刷+CNC抛光边+底座一体", remarks: "双层中空结构内含可活动小配件，底座一体成型，摇晃可动", confidence: 0.80 },
];

interface LocationState {
  items: ExtractedItemInfo[];
  imageUrls?: string[];
}

export default function RQFPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const state = location.state as LocationState | null;

  const [useDemoItems, setUseDemoItems] = useState(false);
  const items = state?.items || (useDemoItems ? DEMO_ITEMS : []);

  const [formData, setFormData] = useState({
    title: "",
    companyName: "",
    contactPerson: "",
    contactPhone: "",
    projectDescription: "",
    deliveryDate: "",
    paymentTerms: "预付30%，发货前付清",
    quoteDeadline: "",
  });

  // 演示模式下自动填充表单
  useEffect(() => {
    if (useDemoItems) {
      setFormData({
        title: "2026年Q3铝型材框架采购项目",
        companyName: "某某智能制造有限公司",
        contactPerson: "张经理",
        contactPhone: "138-0000-1234",
        projectDescription: "新建自动化生产线框架结构，需采购工业铝型材及相关配件。要求供应商具备ISO9001认证，提供材质证明和出厂检验报告。",
        deliveryDate: "2026-08-30",
        paymentTerms: "预付30%，发货前付清",
        quoteDeadline: "2026-07-30",
      });
    }
  }, [useDemoItems]);

  const [generatedHtml, setGeneratedHtml] = useState("");
  const [activeTab, setActiveTab] = useState("form");

  // tRPC mutation
  const createRQFMutation = trpc.rqf.create.useMutation({
    onSuccess: (data) => {
      setGeneratedHtml(data.html);
      setActiveTab("preview");
      toast({
        title: "RQF生成成功",
        description: `文档编号：${data.rqfCode}，包含 ${data.itemCount} 个物品`,
      });
    },
    onError: (error) => {
      toast({
        title: "生成失败",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // 空状态
  if (!state?.items && !useDemoItems) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <Card className="text-center p-8 max-w-md">
          <AlertCircle className="w-12 h-12 text-yellow-500 mx-auto mb-4" />
          <p className="text-gray-600 mb-2">没有物品数据</p>
          <p className="text-gray-400 text-sm mb-4">请先完成AI提取步骤，或加载演示数据体验RQF生成</p>
          <div className="flex gap-3 justify-center">
            <Button variant="outline" onClick={() => navigate("/")} className="gap-2">
              <ArrowLeft className="w-4 h-4" />
              返回首页
            </Button>
            <Button
              onClick={() => {
                setUseDemoItems(true);
                toast({ title: "演示数据已加载", description: "共5个模拟物品" });
              }}
              className="gap-2"
              variant="secondary"
            >
              <Play className="w-4 h-4" />
              加载演示数据
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const handleSubmit = async () => {
    if (!formData.title.trim()) {
      toast({
        title: "请填写标题",
        description: "RQF文档标题不能为空",
        variant: "destructive",
      });
      return;
    }

    // 传递图片URL（如果有上传的图片）
    const imageUrls = state?.imageUrls || [];

    await createRQFMutation.mutateAsync({
      ...formData,
      itemIds: items.map((item) => item.id || 0).filter((id) => id > 0),
      imageUrls,
      items: items.map((item) => ({
        itemName: item.itemName,
        specification: item.specification || undefined,
        material: item.material || undefined,
        length: item.length ?? null,
        width: item.width ?? null,
        height: item.height ?? null,
        crossSection: item.crossSection || undefined,
        crossSectionParams: item.crossSectionParams ?? undefined,
        tolerance: item.tolerance || undefined,
        quantity: item.quantity === null ? null : (item.quantity ?? null),
        unit: item.unit,
        surfaceTreatment: item.surfaceTreatment || undefined,
        remarks: item.remarks || undefined,
      })),
    });
  };

  // 导出CSV
  const exportCSV = () => {
    const headers = [
      "序号", "物品名称", "规格型号", "材质", "长度(mm)", "宽度(mm)", "高度(mm)",
      "截面形状", "公差", "数量", "单位", "表面处理", "备注",
    ];
    const rows = items.map((item, index) => [
      index + 1, item.itemName, item.specification || "", item.material || "",
      item.length || "", item.width || "", item.height || "", item.crossSection || "",
      item.tolerance || "", item.quantity, item.unit, item.surfaceTreatment || "", item.remarks || "",
    ]);
    const csvContent = [headers, ...rows].map((row) => row.map((cell) => `"${cell}"`).join(",")).join("\n");
    const blob = new Blob(["\ufeff" + csvContent], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `RQF_${formData.title || "导出"}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast({ title: "导出成功", description: "CSV文件已下载" });
  };

  // 打印
  const handlePrint = () => {
    const printWindow = window.open("", "_blank");
    if (printWindow) {
      printWindow.document.write(`
        <!DOCTYPE html><html><head><title>RQF - ${formData.title}</title>
        <style>body{font-family:Arial,sans-serif;padding:20px}table{border-collapse:collapse;width:100%;margin-top:20px}th,td{border:1px solid #ddd;padding:8px;text-align:left}th{background:#f2f2f2}.header{text-align:center;margin-bottom:30px}.header h1{font-size:24px;margin-bottom:10px}.info{margin-bottom:20px}.info-row{display:flex;margin-bottom:5px}.info-label{font-weight:bold;width:120px}</style></head>
        <body><div class="header"><h1>报价请求单 (RQF)</h1><p>${formData.title}</p></div>
        <div class="info">
          <div class="info-row"><span class="info-label">企业名称：</span>${formData.companyName}</div>
          <div class="info-row"><span class="info-label">联系人：</span>${formData.contactPerson}</div>
          <div class="info-row"><span class="info-label">联系电话：</span>${formData.contactPhone}</div>
          <div class="info-row"><span class="info-label">交付要求：</span>${formData.deliveryDate}</div>
          <div class="info-row"><span class="info-label">付款条款：</span>${formData.paymentTerms}</div>
          <div class="info-row"><span class="info-label">报价截止：</span>${formData.quoteDeadline}</div>
        </div>
        ${generatedHtml}
        <div style="margin-top:30px;text-align:center"><button onclick="window.print()">打印</button></div>
        </body></html>
      `);
      printWindow.document.close();
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <Toaster />
      <header className="bg-white dark:bg-gray-800 shadow-sm border-b">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => navigate("/")} className="gap-2">
              <ArrowLeft className="w-4 h-4" />
              返回
            </Button>
            <Separator orientation="vertical" className="h-6" />
            <div>
              <h1 className="text-lg font-bold">生成RQF文档</h1>
              <p className="text-xs text-gray-500">共 {items.length} 个物品待生成报价请求</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={exportCSV} className="gap-2">
              <Download className="w-4 h-4" />
              导出CSV
            </Button>
            {generatedHtml && (
              <Button size="sm" variant="outline" onClick={handlePrint} className="gap-2">
                <Printer className="w-4 h-4" />
                打印
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-4">
            <TabsTrigger value="form" className="gap-2">
              <FileText className="w-4 h-4" />
              填写信息
            </TabsTrigger>
            <TabsTrigger value="items" className="gap-2">
              <Table className="w-4 h-4" />
              物品清单 ({items.length})
            </TabsTrigger>
            <TabsTrigger value="preview" className="gap-2" disabled={!generatedHtml}>
              <FileText className="w-4 h-4" />
              预览文档
            </TabsTrigger>
          </TabsList>

          <TabsContent value="form">
            <Card>
              <CardHeader>
                <CardTitle>RQF文档信息</CardTitle>
                <CardDescription>填写企业信息和采购要求，这些信息将显示在RQF文档中</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-blue-500" />
                      文档标题 *
                    </Label>
                    <Input value={formData.title} onChange={(e) => setFormData({ ...formData, title: e.target.value })} placeholder="如：2026年Q3铝型材采购项目" />
                  </div>
                  <div className="space-y-2">
                    <Label className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-blue-500" />
                      企业名称
                    </Label>
                    <Input value={formData.companyName} onChange={(e) => setFormData({ ...formData, companyName: e.target.value })} placeholder="您的公司名称" />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="flex items-center gap-2">
                      <User className="w-4 h-4 text-blue-500" />
                      联系人
                    </Label>
                    <Input value={formData.contactPerson} onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })} placeholder="联系人姓名" />
                  </div>
                  <div className="space-y-2">
                    <Label className="flex items-center gap-2">
                      <Phone className="w-4 h-4 text-blue-500" />
                      联系电话
                    </Label>
                    <Input value={formData.contactPhone} onChange={(e) => setFormData({ ...formData, contactPhone: e.target.value })} placeholder="电话号码" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <ClipboardList className="w-4 h-4 text-blue-500" />
                    项目描述
                  </Label>
                  <Textarea value={formData.projectDescription} onChange={(e) => setFormData({ ...formData, projectDescription: e.target.value })} placeholder="描述项目背景、用途、技术要求等" rows={3} />
                </div>
                <Separator />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-blue-500" />
                      交付日期
                    </Label>
                    <Input value={formData.deliveryDate} onChange={(e) => setFormData({ ...formData, deliveryDate: e.target.value })} placeholder="如：2026-08-30" />
                  </div>
                  <div className="space-y-2">
                    <Label className="flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-blue-500" />
                      付款条款
                    </Label>
                    <Input value={formData.paymentTerms} onChange={(e) => setFormData({ ...formData, paymentTerms: e.target.value })} placeholder="如：预付30%，发货前付清" />
                  </div>
                  <div className="space-y-2">
                    <Label className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-blue-500" />
                      报价截止
                    </Label>
                    <Input value={formData.quoteDeadline} onChange={(e) => setFormData({ ...formData, quoteDeadline: e.target.value })} placeholder="如：2026-07-30" />
                  </div>
                </div>
                <Button onClick={handleSubmit} disabled={createRQFMutation.isPending} className="w-full gap-2" size="lg">
                  {createRQFMutation.isPending ? (
                    <><Loader2 className="w-4 h-4 animate-spin" />生成中...</>
                  ) : (
                    <>生成RQF文档<ArrowRight className="w-4 h-4" /></>
                  )}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="items">
            <Card>
              <CardHeader>
                <CardTitle>物品清单</CardTitle>
                <CardDescription>以下物品将包含在RQF文档中</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="border rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 dark:bg-gray-800">
                      <tr>
                        <th className="px-4 py-3 text-left">序号</th>
                        <th className="px-4 py-3 text-left">物品名称</th>
                        <th className="px-4 py-3 text-left">规格型号</th>
                        <th className="px-4 py-3 text-left">材质</th>
                        <th className="px-4 py-3 text-right">尺寸(mm)</th>
                        <th className="px-4 py-3 text-center">数量</th>
                        <th className="px-4 py-3 text-left">表面处理</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {items.map((item, index) => (
                        <tr key={index} className="hover:bg-gray-50 dark:hover:bg-gray-800">
                          <td className="px-4 py-3">{index + 1}</td>
                          <td className="px-4 py-3 font-medium">{item.itemName}</td>
                          <td className="px-4 py-3">{item.specification || "-"}</td>
                          <td className="px-4 py-3">{item.material || "-"}</td>
                          <td className="px-4 py-3 text-right">
                            {item.length || "?"} × {item.width || "?"} × {item.height || "?"}
                          </td>
                          <td className="px-4 py-3 text-center">
                            {item.quantity !== null && item.quantity !== undefined ? `${item.quantity} ${item.unit}` : <span className="text-yellow-600 font-medium">待议</span>}
                          </td>
                          <td className="px-4 py-3">{item.surfaceTreatment || "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="preview">
            {generatedHtml && (
              <Card>
                <CardHeader>
                  <CardTitle>RQF文档预览</CardTitle>
                  <CardDescription>文档已生成，您可以预览、打印或导出</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="border rounded-lg p-6 bg-white dark:bg-gray-900 max-w-none" dangerouslySetInnerHTML={{ __html: generatedHtml }} />
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
