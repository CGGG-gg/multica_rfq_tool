import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { trpc } from "@/providers/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Toaster } from "@/components/ui/sonner";
import type { ExtractedItemInfo } from "@/types";
import {
  ArrowLeft,
  ArrowRight,
  Edit3,
  Check,
  X,
  Box,
  Ruler,
  Layers,
  AlertCircle,
  Trash2,
  Plus,
  Sparkles,
  Loader2,
  Play,
} from "lucide-react";

// 演示数据 - 亚克力定制周边（与后端Mock一致，数量待议）
const DEMO_ITEMS: ExtractedItemInfo[] = [
  { itemName: "亚克力异形贴纸", specification: "5cm定制款", material: "亚克力PMMA透明板材（厚度2-3mm）", length: null, width: 50, height: 50, crossSection: "异形激光裁切", crossSectionParams: { shape: "异形", additionalParams: "按图案轮廓激光裁切，描边宽度2mm" }, tolerance: "±0.5mm", quantity: null, unit: "个", surfaceTreatment: "UV彩色印刷+双面覆防静电保护膜", remarks: "图案按客户提供设计稿，CNC激光裁切边缘光滑无毛刺", confidence: 0.92 },
  { itemName: "亚克力大立牌", specification: "270mm展示款", material: "亚克力PMMA透明板材（厚度3-5mm）", length: null, width: 270, height: 270, crossSection: "异形裁切+底座插槽", crossSectionParams: { shape: "异形", additionalParams: "底部留3mm插槽配亚克力底座" }, tolerance: "±1mm", quantity: null, unit: "套", surfaceTreatment: "UV彩色印刷+CNC精雕边+覆亮膜", remarks: "含配套亚克力底座，独立OPP袋包装，图案双面印刷不褪色", confidence: 0.88 },
  { itemName: "迷你亚克力贴纸", specification: "15mm迷你款", material: "亚克力PMMA透明板材（厚度1-2mm）", length: null, width: 15, height: 15, crossSection: "异形激光微切", crossSectionParams: { shape: "异形", additionalParams: "最小尺寸激光微切精度0.3mm" }, tolerance: "±0.3mm", quantity: null, unit: "个", surfaceTreatment: "UV印刷+背胶", remarks: "自带背胶可直接粘贴，适用于手账/手机壳/礼品装饰", confidence: 0.85 },
  { itemName: "亚克力挂件", specification: "50mm挂饰款", material: "亚克力PMMA透明板材（厚度2-3mm）", length: null, width: 50, height: 50, crossSection: "异形裁切+顶部打孔", crossSectionParams: { shape: "异形", additionalParams: "顶部打4mm孔配金属挂扣+珠链" }, tolerance: "±0.5mm", quantity: null, unit: "套", surfaceTreatment: "双面UV印刷+覆亮膜", remarks: "含金属挂扣和珠链配件，双面图案一致，透光率≥92%", confidence: 0.86 },
  { itemName: "亚克力摇摇乐立牌", specification: "80mm双层款", material: "亚克力PMMA透明板材（双层结构）", length: null, width: 80, height: 80, crossSection: "异形裁切+中空内嵌层", crossSectionParams: { shape: "异形", additionalParams: "双层中空结构，中间夹层可晃动" }, tolerance: "±0.5mm", quantity: null, unit: "套", surfaceTreatment: "UV印刷+CNC抛光边+底座一体", remarks: "双层中空结构内含可活动小配件，底座一体成型，摇晃可动", confidence: 0.80 },
];

interface LocationState {
  items: ExtractedItemInfo[];
  uploadId: number;
  imageUrls?: string[];
}

export default function ExtractPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const state = location.state as LocationState | null;

  const [items, setItems] = useState<ExtractedItemInfo[]>(state?.items || []);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<Partial<ExtractedItemInfo>>({});
  const [selectedItems, setSelectedItems] = useState<Set<number>>(new Set());

  // tRPC mutations
  const updateMutation = trpc.upload.updateItem.useMutation({
    onSuccess: () => {
      toast({ title: "更新成功", description: "物品信息已保存" });
    },
    onError: (error) => {
      toast({ title: "更新失败", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = trpc.upload.deleteItem.useMutation({
    onSuccess: () => {
      toast({ title: "删除成功" });
    },
    onError: (error) => {
      toast({ title: "删除失败", description: error.message, variant: "destructive" });
    },
  });

  if (!state?.items && items.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <Card className="text-center p-8 max-w-md">
          <AlertCircle className="w-12 h-12 text-yellow-500 mx-auto mb-4" />
          <p className="text-gray-600 mb-2">没有提取到物品信息</p>
          <p className="text-gray-400 text-sm mb-4">请先上传图片进行AI提取，或加载演示数据体验功能</p>
          <div className="flex gap-3 justify-center">
            <Button variant="outline" onClick={() => navigate("/")} className="gap-2">
              <ArrowLeft className="w-4 h-4" />
              返回首页
            </Button>
            <Button
              onClick={() => {
                setItems(DEMO_ITEMS);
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

  // 开始编辑
  const startEdit = (item: ExtractedItemInfo, index: number) => {
    setEditingId(index);
    setEditForm({ ...item });
  };

  // 保存编辑
  const saveEdit = async (index: number) => {
    const updated = { ...items[index], ...editForm };
    const newItems = [...items];
    newItems[index] = updated;
    setItems(newItems);
    setEditingId(null);

    // 如果有数据库ID，更新数据库
    if (updated.id) {
      await updateMutation.mutateAsync({
        id: updated.id,
        ...editForm,
      });
    } else {
      toast({ title: "已更新", description: "编辑结果已保存到本地" });
    }
  };

  // 取消编辑
  const cancelEdit = () => {
    setEditingId(null);
    setEditForm({});
  };

  // 删除物品
  const deleteItem = async (index: number) => {
    const item = items[index];
    if (item.id) {
      await deleteMutation.mutateAsync({ id: item.id });
    }
    const newItems = items.filter((_, i) => i !== index);
    setItems(newItems);
  };

  // 添加新物品
  const addNewItem = () => {
    const newItem: ExtractedItemInfo = {
      itemName: "新物品",
      specification: "",
      material: "",
      length: null,
      width: null,
      height: null,
      crossSection: "",
      crossSectionParams: null,
      tolerance: "",
      quantity: 1,
      unit: "件",
      surfaceTreatment: "",
      remarks: "",
      confidence: 1,
    };
    setItems([...items, newItem]);
    startEdit(newItem, items.length);
  };

  // 切换选中
  const toggleSelect = (index: number) => {
    const newSet = new Set(selectedItems);
    if (newSet.has(index)) {
      newSet.delete(index);
    } else {
      newSet.add(index);
    }
    setSelectedItems(newSet);
  };

  // 全选
  const selectAll = () => {
    if (selectedItems.size === items.length) {
      setSelectedItems(new Set());
    } else {
      setSelectedItems(new Set(items.map((_, i) => i)));
    }
  };

  // 生成RQF
  const handleGenerateRQF = () => {
    if (selectedItems.size === 0) {
      toast({
        title: "请选择物品",
        description: "至少选择一个物品生成RQF",
        variant: "destructive",
      });
      return;
    }
    const selected = items.filter((_, i) => selectedItems.has(i));
    // 传递图片URL（如果有）
    const imageUrls = state?.imageUrls || [];
    navigate("/rqf", { state: { items: selected, imageUrls } });
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <Toaster />

      {/* Header */}
      <header className="bg-white dark:bg-gray-800 shadow-sm border-b sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate("/")}
              className="gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              返回
            </Button>
            <Separator orientation="vertical" className="h-6" />
            <div>
              <h1 className="text-lg font-bold">AI提取结果</h1>
              <p className="text-xs text-gray-500">
                共识别 {items.length} 个物品，请核对并编辑
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="gap-1">
              <Sparkles className="w-3 h-3" />
              AI识别
            </Badge>
            <Button
              size="sm"
              variant="outline"
              onClick={addNewItem}
              className="gap-1"
            >
              <Plus className="w-4 h-4" />
              添加物品
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6">
        {/* 操作栏 */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={selectAll}
            >
              {selectedItems.size === items.length ? "取消全选" : "全选"}
            </Button>
            <span className="text-sm text-gray-500">
              已选择 {selectedItems.size} 个物品
            </span>
          </div>
          <Button
            onClick={handleGenerateRQF}
            disabled={selectedItems.size === 0}
            className="gap-2"
          >
            生成RQF文档
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>

        {/* 物品列表 */}
        <div className="space-y-4">
          {items.map((item, index) => (
            <Card
              key={index}
              className={`border-l-4 transition-all ${
                selectedItems.has(index)
                  ? "border-l-blue-500 border-blue-200 dark:border-blue-800"
                  : "border-l-gray-300 dark:border-l-gray-600"
              }`}
            >
              <CardContent className="p-4">
                {editingId === index ? (
                  /* 编辑模式 */
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-medium flex items-center gap-2">
                        <Edit3 className="w-4 h-4 text-blue-500" />
                        编辑物品 #{index + 1}
                      </h3>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={cancelEdit}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => saveEdit(index)}
                          disabled={updateMutation.isPending}
                        >
                          {updateMutation.isPending ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Check className="w-4 h-4" />
                          )}
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div className="space-y-1">
                        <Label>物品名称</Label>
                        <Input
                          value={editForm.itemName || ""}
                          onChange={(e) =>
                            setEditForm({ ...editForm, itemName: e.target.value })
                          }
                          placeholder="如：工业铝型材"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>规格型号</Label>
                        <Input
                          value={editForm.specification || ""}
                          onChange={(e) =>
                            setEditForm({ ...editForm, specification: e.target.value })
                          }
                          placeholder="如：4040-2.0"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>材质</Label>
                        <Input
                          value={editForm.material || ""}
                          onChange={(e) =>
                            setEditForm({ ...editForm, material: e.target.value })
                          }
                          placeholder="如：铝合金6063-T5"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>截面形状</Label>
                        <Input
                          value={editForm.crossSection || ""}
                          onChange={(e) =>
                            setEditForm({ ...editForm, crossSection: e.target.value })
                          }
                          placeholder="如：方管、T型材"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 md:grid-cols-6 gap-4">
                      <div className="space-y-1">
                        <Label>长度(mm)</Label>
                        <Input
                          type="number"
                          value={editForm.length || ""}
                          onChange={(e) =>
                            setEditForm({
                              ...editForm,
                              length: e.target.value ? parseFloat(e.target.value) : null,
                            })
                          }
                          placeholder="长度"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>宽度(mm)</Label>
                        <Input
                          type="number"
                          value={editForm.width || ""}
                          onChange={(e) =>
                            setEditForm({
                              ...editForm,
                              width: e.target.value ? parseFloat(e.target.value) : null,
                            })
                          }
                          placeholder="宽度"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>高度(mm)</Label>
                        <Input
                          type="number"
                          value={editForm.height || ""}
                          onChange={(e) =>
                            setEditForm({
                              ...editForm,
                              height: e.target.value ? parseFloat(e.target.value) : null,
                            })
                          }
                          placeholder="高度"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>数量（空=待议）</Label>
                        <Input
                          type="text"
                          value={editForm.quantity === null || editForm.quantity === undefined ? "" : editForm.quantity}
                          onChange={(e) =>
                            setEditForm({
                              ...editForm,
                              quantity: e.target.value.trim() === "" ? null : parseInt(e.target.value) || null,
                            })
                          }
                          placeholder="留空表示待议"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>单位</Label>
                        <Input
                          value={editForm.unit || "件"}
                          onChange={(e) =>
                            setEditForm({ ...editForm, unit: e.target.value })
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>公差</Label>
                        <Input
                          value={editForm.tolerance || ""}
                          onChange={(e) =>
                            setEditForm({ ...editForm, tolerance: e.target.value })
                          }
                          placeholder="如：±0.1mm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <Label>表面处理</Label>
                        <Input
                          value={editForm.surfaceTreatment || ""}
                          onChange={(e) =>
                            setEditForm({ ...editForm, surfaceTreatment: e.target.value })
                          }
                          placeholder="如：阳极氧化、喷砂"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>备注</Label>
                        <Input
                          value={editForm.remarks || ""}
                          onChange={(e) =>
                            setEditForm({ ...editForm, remarks: e.target.value })
                          }
                          placeholder="其他要求或说明"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  /* 展示模式 */
                  <div>
                    <div className="flex items-start justify-between">
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={selectedItems.has(index)}
                          onChange={() => toggleSelect(index)}
                          className="mt-1 w-4 h-4 rounded border-gray-300"
                        />
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <Box className="w-4 h-4 text-blue-500" />
                            <h3 className="font-semibold text-base">
                              {item.itemName || "未命名物品"}
                            </h3>
                            <Badge variant="outline" className="text-xs">
                              {item.specification || "无规格"}
                            </Badge>
                            {item.confidence < 0.7 && (
                              <Badge variant="secondary" className="text-xs gap-1">
                                <AlertCircle className="w-3 h-3" />
                                低置信度
                              </Badge>
                            )}
                          </div>

                          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-1 text-sm">
                            <div className="flex items-center gap-1 text-gray-600">
                              <Layers className="w-3 h-3" />
                              <span>材质：{item.material || "-"}</span>
                            </div>
                            <div className="flex items-center gap-1 text-gray-600">
                              <Ruler className="w-3 h-3" />
                              <span>
                                尺寸：
                                {item.length || "?"} × {item.width || "?"} × {item.height || "?"} mm
                              </span>
                            </div>
                            <div className="flex items-center gap-1 text-gray-600">
                              <span>截面：{item.crossSection || "-"}</span>
                            </div>
                            <div className="flex items-center gap-1 text-gray-600">
                              <span>公差：{item.tolerance || "-"}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-4 mt-1 text-sm text-gray-500">
                            <span>数量：{item.quantity !== null && item.quantity !== undefined ? `${item.quantity} ${item.unit}` : <span className="text-yellow-600 font-medium">待议</span>}</span>
                            <span>表面处理：{item.surfaceTreatment || "-"}</span>
                            {item.remarks && (
                              <span className="text-yellow-600">备注：{item.remarks}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => startEdit(item, index)}
                        >
                          <Edit3 className="w-4 h-4 text-gray-500" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => deleteItem(index)}
                          disabled={deleteMutation.isPending}
                        >
                          <Trash2 className="w-4 h-4 text-red-500" />
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        {/* 底部操作 */}
        <div className="mt-6 flex justify-between">
          <Button variant="outline" onClick={() => navigate("/")} className="gap-2">
            <ArrowLeft className="w-4 h-4" />
            重新上传
          </Button>
          <Button
            onClick={handleGenerateRQF}
            disabled={selectedItems.size === 0}
            className="gap-2"
            size="lg"
          >
            生成RQF文档
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </main>
    </div>
  );
}
