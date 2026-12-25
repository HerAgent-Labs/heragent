import { BadRequestException, Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('Finance')
@Controller('finance')
export class FinanceController {
  @Post('preview')
  @HttpCode(200)
  @ApiOperation({ summary: 'Summarize supplied direct XLM payments; no storage or blockchain submission' })
  async preview(@Body() body: unknown) {
    const { previewStatement } = await import('../../../packages/agent-core/finance.mjs');
    try {
      return previewStatement(body).summary;
    } catch (error) {
      if (error instanceof TypeError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }
}
