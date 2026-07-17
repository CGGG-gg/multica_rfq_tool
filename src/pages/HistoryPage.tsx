import { useState } from "react";
import { useNavigate } from "react-router";
import { trpc } from "@/providers/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { Toaster } from "@/components/ui/sonner";
import {
  ArrowLeft,
  FileText,
  Clock,
  ChevronRight,
  Trash2,
  Loader2,
  Package,
  AlertCircle,
} from "lucide-react";

export default function HistoryPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [page, setPage] = useState(1);

  // tRPC queries
  const { data: rqfData, isLoading: rqfLoading } = trpc.rqf.list.useQuery({
    page,
    pageSize: 10,
  });

  const { data: itemData, isLoading: itemLoading } = trpc.upload.list.useQuery({
    page,
    pageSize: 10,
  });

  const deleteMutation = trpc.rqf.delete.useMutation({
    onSuccess: () => {
      toast({ title: "删除成功" });
    },
    onError: (error) => {
      toast({ title: "删除失败", description: error.message, variant: "destructive" });
    },
  });

  const statusMap = {
    draft: { label: "草稿", color: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200" },
    published: { label: "已发布", color: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200" },
    completed: { label: "已完成", color: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200" },
    cancelled: { label: "已取消", color: "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300" },
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <Toaster />

      {/* Header */}
      <header className="bg-white dark:bg-gray-800 shadow-sm border-b">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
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
              <h1 className="text-lg font-bold">历史记录</h1>
              <p className="text-xs text-gray-500">查看已生成的RQF文档和提取记录</p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6">
        {/* RQF文档列表 */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-blue-500" />
              RQF文档
            </CardTitle>
            <CardDescription>
              已生成的报价请求文档
            </CardDescription>
          </CardHeader>
          <CardContent>
            {rqfLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
              </div>
            ) : !rqfData?.items?.length ? (
              <div className="text-center py-8 text-gray-500">
                <AlertCircle className="w-10 h-10 mx-auto mb-2 text-gray-300" />
                <p>暂无RQF文档</p>
                <Button
                  variant="link"
                  onClick={() => navigate("/")}
                  className="mt-2"
                >
                  去创建
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                {rqfData.items.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between p-3 rounded-lg border hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                    onClick={() => navigate(`/rqf/${doc.id}`)}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900 rounded-lg flex items-center justify-center">
                        <FileText className="w-5 h-5 text-blue-600 dark:text-blue-300" />
                      </div>
                      <div>
                        <p className="font-medium text-sm">{doc.title || "未命名文档"}</p>
                        <div className="flex items-center gap-2 text-xs text-gray-500 mt-1">
                          <span>{doc.rqfCode}</span>
                          <span>·</span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {doc.createdAt
                              ? new Date(doc.createdAt).toLocaleDateString()
                              : "-"}
                          </span>
                          <span>·</span>
                          <span>{doc.totalItems || 0} 个物品</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="secondary"
                        className={
                          statusMap[doc.status as keyof typeof statusMap]?.color || ""
                        }
                      >
                        {statusMap[doc.status as keyof typeof statusMap]?.label || doc.status}
                      </Badge>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (doc.id) deleteMutation.mutate({ id: doc.id });
                        }}
                        disabled={deleteMutation.isPending}
                      >
                        <Trash2 className="w-4 h-4 text-red-500" />
                      </Button>
                      <ChevronRight className="w-4 h-4 text-gray-400" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 提取记录 */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="w-5 h-5 text-green-500" />
              提取记录
            </CardTitle>
            <CardDescription>
              AI从历史图片中提取的物品信息
            </CardDescription>
          </CardHeader>
          <CardContent>
            {itemLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
              </div>
            ) : !itemData?.items?.length ? (
              <div className="text-center py-8 text-gray-500">
                <AlertCircle className="w-10 h-10 mx-auto mb-2 text-gray-300" />
                <p>暂无提取记录</p>
              </div>
            ) : (
              <div className="space-y-3">
                {itemData.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-3 rounded-lg border hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-green-100 dark:bg-green-900 rounded-lg flex items-center justify-center">
                        <Package className="w-5 h-5 text-green-600 dark:text-green-300" />
                      </div>
                      <div>
                        <p className="font-medium text-sm">
                          {item.itemName || "未命名物品"}
                        </p>
                        <div className="flex items-center gap-2 text-xs text-gray-500 mt-1">
                          <span>{item.specification || "无规格"}</span>
                          <span>·</span>
                          <span>{item.material || "未知材质"}</span>
                          <span>·</span>
                          <span>
                            {item.length && item.width
                              ? `${item.length}×${item.width}×${item.height || "?"}mm`
                              : "尺寸未识别"}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-gray-500">
                        {item.quantity} {item.unit}
                      </span>
                      <Badge variant="outline" className="text-xs">
                        {item.isEdited === "1" ? "已编辑" : "AI提取"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
