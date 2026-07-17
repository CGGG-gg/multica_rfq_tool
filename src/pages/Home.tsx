import { useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router";
import { trpc } from "@/providers/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { Toaster } from "@/components/ui/sonner";
import {
  Upload,
  X,
  ImageIcon,
  FileText,
  Sparkles,
  ArrowRight,
  Loader2,
  Camera,
  History,
} from "lucide-react";

interface PreviewImage {
  id: string;
  file: File;
  preview: string;
  base64: string;
}

export default function Home() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [images, setImages] = useState<PreviewImage[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // tRPC mutation
  const uploadMutation = trpc.upload.uploadAndExtract.useMutation({
    onSuccess: (data) => {
      toast({
        title: "提取成功",
        description: data.message || `成功提取 ${data.items?.length || 0} 个物品`,
      });
      // 导航到提取结果页
      if (data.items && data.items.length > 0) {
        navigate("/extract", { state: { items: data.items, uploadId: data.uploadId, imageUrls: data.imageUrls || [] } });
      }
      setIsUploading(false);
    },
    onError: (error) => {
      toast({
        title: "处理失败",
        description: error.message,
        variant: "destructive",
      });
      setIsUploading(false);
    },
  });

  // 将文件转为base64
  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  // 处理文件选择
  const handleFiles = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;

      const newImages: PreviewImage[] = [];
      for (let i = 0; i < Math.min(files.length, 5 - images.length); i++) {
        const file = files[i];
        if (!file.type.startsWith("image/")) continue;

        try {
          const base64 = await fileToBase64(file);
          newImages.push({
            id: `${Date.now()}-${i}`,
            file,
            preview: URL.createObjectURL(file),
            base64,
          });
        } catch {
          console.error("Failed to convert file to base64");
        }
      }

      setImages((prev) => [...prev, ...newImages].slice(0, 5));
    },
    [images.length]
  );

  // 删除图片
  const removeImage = (id: string) => {
    setImages((prev) => {
      const filtered = prev.filter((img) => img.id !== id);
      return filtered;
    });
  };

  // 上传并提取
  const handleUpload = async () => {
    if (images.length === 0) {
      toast({
        title: "请先选择图片",
        description: "至少上传一张商品截图",
        variant: "destructive",
      });
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);

    // 模拟进度
    const progressInterval = setInterval(() => {
      setUploadProgress((prev) => Math.min(prev + 10, 80));
    }, 500);

    try {
      await uploadMutation.mutateAsync({
        images: images.map((img) => img.base64),
        originalNames: images.map((img) => img.file.name),
      });
    } finally {
      clearInterval(progressInterval);
      setUploadProgress(100);
    }
  };

  // 拖拽处理
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    handleFiles(e.dataTransfer.files);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800">
      <Toaster />

      {/* Header */}
      <header className="bg-white dark:bg-gray-800 shadow-sm border-b">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center">
              <FileText className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900 dark:text-white">
                智能RQF生成助手
              </h1>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                从商品图片自动生成企业级报价请求文档
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/history")}
            className="gap-2"
          >
            <History className="w-4 h-4" />
            历史记录
          </Button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8">
        {/* 步骤说明 */}
        <div className="grid grid-cols-3 gap-4 mb-8">
          <Card className="border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20">
            <CardContent className="p-4 text-center">
              <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center mx-auto mb-2">
                <Camera className="w-5 h-5 text-white" />
              </div>
              <p className="text-sm font-medium text-blue-900 dark:text-blue-100">1. 上传截图</p>
              <p className="text-xs text-blue-600 dark:text-blue-300 mt-1">
                上传淘宝商品详情页截图
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-center">
              <div className="w-10 h-10 bg-gray-200 dark:bg-gray-700 rounded-full flex items-center justify-center mx-auto mb-2">
                <Sparkles className="w-5 h-5 text-gray-600 dark:text-gray-300" />
              </div>
              <p className="text-sm font-medium">2. AI智能提取</p>
              <p className="text-xs text-gray-500 mt-1">
                自动识别尺寸、材质、规格
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-center">
              <div className="w-10 h-10 bg-gray-200 dark:bg-gray-700 rounded-full flex items-center justify-center mx-auto mb-2">
                <FileText className="w-5 h-5 text-gray-600 dark:text-gray-300" />
              </div>
              <p className="text-sm font-medium">3. 生成RQF</p>
              <p className="text-xs text-gray-500 mt-1">
                导出企业级报价文档
              </p>
            </CardContent>
          </Card>
        </div>

        {/* 上传区域 */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Upload className="w-5 h-5" />
              上传商品截图
            </CardTitle>
            <CardDescription>
              支持淘宝、京东等商品详情页截图，最多5张。AI将自动识别提取物品信息。
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* 拖拽上传区域 */}
            <div
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`
                border-2 border-dashed rounded-lg p-8 text-center cursor-pointer
                transition-colors duration-200
                ${
                  images.length > 0
                    ? "border-blue-300 bg-blue-50 dark:bg-blue-900/10"
                    : "border-gray-300 hover:border-gray-400 dark:border-gray-600"
                }
              `}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => handleFiles(e.target.files)}
              />
              <ImageIcon className="w-12 h-12 text-gray-400 mx-auto mb-3" />
              <p className="text-sm text-gray-600 dark:text-gray-300 mb-1">
                点击或拖拽图片到此处上传
              </p>
              <p className="text-xs text-gray-400">
                支持 PNG、JPG、JPEG、WebP 格式，单张不超过10MB
              </p>
            </div>

            {/* 图片预览 */}
            {images.length > 0 && (
              <div className="mt-4">
                <p className="text-sm font-medium mb-2">
                  已选择 {images.length}/5 张图片
                </p>
                <div className="grid grid-cols-5 gap-3">
                  {images.map((img) => (
                    <div key={img.id} className="relative group">
                      <img
                        src={img.preview}
                        alt="Preview"
                        className="w-full aspect-square object-cover rounded-lg border"
                      />
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeImage(img.id);
                        }}
                        className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 text-white rounded-full
                                   flex items-center justify-center opacity-0 group-hover:opacity-100
                                   transition-opacity shadow-md"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  {/* 添加更多占位 */}
                  {Array.from({ length: 5 - images.length }).map((_, i) => (
                    <div
                      key={`placeholder-${i}`}
                      className="aspect-square rounded-lg border-2 border-dashed border-gray-200 dark:border-gray-700
                                 flex items-center justify-center text-gray-300"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <span className="text-2xl">+</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 上传进度 */}
            {isUploading && (
              <div className="mt-4">
                <div className="flex justify-between text-sm mb-1">
                  <span>正在处理...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <Progress value={uploadProgress} className="h-2" />
                <p className="text-xs text-gray-500 mt-2">
                  AI正在分析图片，提取物品规格参数，请稍候...
                </p>
              </div>
            )}

            <Separator className="my-4" />

            {/* 操作按钮 */}
            <div className="flex gap-3">
              <Button
                onClick={handleUpload}
                disabled={images.length === 0 || isUploading}
                className="flex-1 gap-2"
                size="lg"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    处理中...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    开始AI提取
                  </>
                )}
              </Button>
              {images.length > 0 && (
                <Button
                  variant="outline"
                  onClick={() => setImages([])}
                  disabled={isUploading}
                >
                  清空
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* 使用说明 */}
        <Card className="bg-gray-50 dark:bg-gray-800/50">
          <CardHeader>
            <CardTitle className="text-base">使用提示</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-gray-600 dark:text-gray-400 space-y-2">
            <p className="flex items-start gap-2">
              <ArrowRight className="w-4 h-4 mt-0.5 text-blue-500 flex-shrink-0" />
              截图时请确保商品信息清晰可见，包括尺寸标注、材质说明、规格参数
            </p>
            <p className="flex items-start gap-2">
              <ArrowRight className="w-4 h-4 mt-0.5 text-blue-500 flex-shrink-0" />
              支持多张图片合并识别，AI会自动整合信息并去重
            </p>
            <p className="flex items-start gap-2">
              <ArrowRight className="w-4 h-4 mt-0.5 text-blue-500 flex-shrink-0" />
              提取结果可手动编辑修正，确保信息准确后生成RQF文档
            </p>
            <p className="flex items-start gap-2">
              <ArrowRight className="w-4 h-4 mt-0.5 text-blue-500 flex-shrink-0" />
              生成的RQF支持导出为Excel表格，可直接发送给供应商报价
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
